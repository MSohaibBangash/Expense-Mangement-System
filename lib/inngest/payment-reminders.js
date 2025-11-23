import { inngest } from "./client";
import connectDB from "@/lib/mongodb";
import Expense from "@/models/Expense";
import Settlement from "@/models/Settlement";
import User from "@/models/User";
import { resend } from "./client";

export const paymentReminders = inngest.createFunction(
  { id: "send-payment-reminders" },
  { cron: "0 10 * * *" }, // daily at 10 AM UTC
  async ({ step }) => {
    await connectDB();

    /* 1. fetch all users that still owe money */
    const users = await step.run("fetch‑debts", async () => {
      const allUsers = await User.find().select("_id name email");
      const usersWithDebts = [];

      for (const user of allUsers) {
        // Get 1-to-1 expenses
        const expenses = await Expense.find({
          groupId: null,
          $or: [
            { paidByUserId: user._id },
            { "splits.userId": user._id },
          ],
        });

        let youOwe = 0;
        const debts = [];

        for (const e of expenses) {
          const isPayer = e.paidByUserId.toString() === user._id.toString();
          const mySplit = e.splits.find(
            (s) => s.userId.toString() === user._id.toString()
          );

          if (!isPayer && mySplit && !mySplit.paid) {
            youOwe += mySplit.amount;
            const payer = await User.findById(e.paidByUserId).select("name");
            debts.push({
              name: payer?.name || "Unknown",
              amount: mySplit.amount,
            });
          }
        }

        // Apply settlements
        const settlements = await Settlement.find({
          groupId: null,
          receivedByUserId: user._id,
        });

        for (const s of settlements) {
          youOwe -= s.amount;
          const payer = await User.findById(s.paidByUserId).select("name");
          const debtIndex = debts.findIndex(
            (d) => d.name === payer?.name || "Unknown"
          );
          if (debtIndex >= 0) {
            debts[debtIndex].amount = Math.max(0, debts[debtIndex].amount - s.amount);
          }
        }

        if (youOwe > 0 && debts.length > 0) {
          usersWithDebts.push({
            _id: user._id,
            name: user.name,
            email: user.email,
            debts: debts.filter((d) => d.amount > 0),
          });
        }
      }

      return usersWithDebts;
    });

    /* 2. build & send one e‑mail per user */
    const results = await step.run("send‑emails", async () => {
      return Promise.all(
        users.map(async (u) => {
          const rows = u.debts
            .map(
              (d) => `
                <tr>
                  <td style="padding:4px 8px;">${d.name}</td>
                  <td style="padding:4px 8px;">$${d.amount.toFixed(2)}</td>
                </tr>
              `
            )
            .join("");

          if (!rows) return { userId: u._id.toString(), skipped: true };

          const html = `
            <h2>Splitr – Payment Reminder</h2>
            <p>Hi ${u.name}, you have the following outstanding balances:</p>
            <table cellspacing="0" cellpadding="0" border="1" style="border-collapse:collapse;">
              <thead>
                <tr><th>To</th><th>Amount</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
            <p>Please settle up soon. Thanks!</p>
          `;

          try {
            await resend.emails.send({
              from: "Splitr <noreply@splitr.com>",
              to: u.email,
              subject: "You have pending payments on Splitr",
              html,
            });
            return { userId: u._id.toString(), success: true };
          } catch (err) {
            return { userId: u._id.toString(), success: false, error: err.message };
          }
        })
      );
    });

    return {
      processed: results.length,
      successes: results.filter((r) => r.success).length,
      failures: results.filter((r) => r.success === false).length,
    };
  }
);
