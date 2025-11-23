import { GoogleGenerativeAI } from "@google/generative-ai";
import { inngest } from "./client";
import connectDB from "@/lib/mongodb";
import Expense from "@/models/Expense";
import User from "@/models/User";
import { resend } from "./client";

/* Gemini model */
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

export const spendingInsights = inngest.createFunction(
  { name: "Generate Spending Insights", id: "generate-spending-insights" },
  { cron: "0 8 1 * *" }, // 1st of every month at 08:00
  async ({ step }) => {
    await connectDB();

    /* ─── 1. Pull users with expenses this month ────────────────────── */
    const users = await step.run("Fetch users with expenses", async () => {
      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);
      lastMonth.setDate(1);
      lastMonth.setHours(0, 0, 0, 0);

      const expenses = await Expense.find({
        date: { $gte: lastMonth },
      }).distinct("createdBy");

      return await User.find({
        _id: { $in: expenses },
      }).select("_id name email");
    });

    /* ─── 2. Iterate users & send insight email ─────────────────────── */
    const results = [];

    for (const user of users) {
      /* a. Pull last-month expenses (skip if none) */
      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);
      lastMonth.setDate(1);
      lastMonth.setHours(0, 0, 0, 0);

      const expenses = await step.run(`Expenses · ${user._id}`, async () => {
        return await Expense.find({
          $or: [
            { paidByUserId: user._id },
            { "splits.userId": user._id },
          ],
          date: { $gte: lastMonth },
        });
      });

      if (!expenses?.length) continue;

      /* b. Build JSON blob for the prompt */
      const expenseData = JSON.stringify({
        expenses,
        totalSpent: expenses.reduce((sum, e) => {
          const userSplit = e.splits.find(
            (s) => s.userId.toString() === user._id.toString()
          );
          return sum + (userSplit?.amount || 0);
        }, 0),
        categories: expenses.reduce((cats, e) => {
          const category = e.category ?? "uncategorised";
          const userSplit = e.splits.find(
            (s) => s.userId.toString() === user._id.toString()
          );
          cats[category] = (cats[category] ?? 0) + (userSplit?.amount || 0);
          return cats;
        }, {}),
      });

      /* c. Prompt + AI call using step.ai.wrap (retry-aware) */
      const prompt = `
As a financial analyst, review this user's spending data for the past month and provide insightful observations and suggestions.
Focus on spending patterns, category breakdowns, and actionable advice for better financial management.
Use a friendly, encouraging tone. Format your response in HTML for an email.

User spending data:
${expenseData}

Provide your analysis in these sections:
1. Monthly Overview
2. Top Spending Categories
3. Unusual Spending Patterns (if any)
4. Saving Opportunities
5. Recommendations for Next Month
      `.trim();

      try {
        const aiResponse = await step.ai.wrap(
          "gemini",
          async (p) => model.generateContent(p),
          prompt
        );

        const htmlBody =
          aiResponse.response.candidates[0]?.content.parts[0]?.text ?? "";

        /* d. Send the email */
        await step.run(`Email · ${user._id}`, async () => {
          await resend.emails.send({
            from: "Splitr <noreply@splitr.com>",
            to: user.email,
            subject: "Your Monthly Spending Insights",
            html: `
              <h1>Your Monthly Financial Insights</h1>
              <p>Hi ${user.name},</p>
              <p>Here's your personalized spending analysis for the past month:</p>
              ${htmlBody}
            `,
          });
        });

        results.push({ userId: user._id.toString(), success: true });
      } catch (err) {
        results.push({
          userId: user._id.toString(),
          success: false,
          error: err.message,
        });
      }
    }

    /* ─── 3. Summary for the cron log ───────────────────────────────── */
    return {
      processed: results.length,
      success: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
    };
  }
);
