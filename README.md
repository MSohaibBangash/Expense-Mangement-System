# Full Stack AI Splitwise Clone with Next JS, MongoDB, Tailwind, Inngest, Shadcn UI 🔥🔥

![splitr](https://github.com/user-attachments/assets/11e138c4-efcf-4a85-8586-f2993da118d8)

## Features

- Custom JWT-based authentication
- MongoDB database with Mongoose
- REST API architecture
- Expense splitting (equal, percentage, exact amounts)
- Group expenses
- Settlement tracking
- Payment reminders via Inngest
- AI-powered spending insights via Google Gemini
- Beautiful UI with Tailwind CSS and Shadcn UI

## Setup Instructions

### Prerequisites

- Node.js 18+ installed
- MongoDB (local or MongoDB Atlas)
- Resend API key (for emails)
- Google Gemini API key (for AI insights)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd ai-splitwise-clone-main
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file in the root directory:
```env
# MongoDB Connection
MONGODB_URI=mongodb://localhost:27017/splitwise
# or for MongoDB Atlas:
# MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/splitwise

# JWT Secret (change this to a random string in production)
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=7d

# API URL (optional, defaults to /api)
NEXT_PUBLIC_API_URL=/api

# Email Service (Resend)
RESEND_API_KEY=your-resend-api-key

# AI Service (Google Gemini)
GEMINI_API_KEY=your-gemini-api-key
```

4. Start the development server:
```bash
npm run dev
```

5. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Tech Stack

- **Frontend**: Next.js 15, React 19, Tailwind CSS
- **Backend**: Next.js API Routes (REST API)
- **Database**: MongoDB with Mongoose
- **Authentication**: Custom JWT-based system
- **Email**: Resend
- **AI**: Google Gemini
- **Background Jobs**: Inngest
- **UI Components**: Shadcn UI

## Project Structure

```
├── app/
│   ├── api/              # REST API routes
│   ├── (auth)/          # Authentication pages
│   └── (main)/          # Main application pages
├── components/           # React components
├── hooks/               # Custom React hooks
├── lib/                 # Utility functions
├── models/              # Mongoose models
└── public/              # Static assets
```

## Features Overview

### Authentication
- User registration and login
- JWT token-based authentication
- Protected routes

### Expenses
- Create expenses with multiple participants
- Split expenses equally, by percentage, or exact amounts
- Track expenses in groups or one-on-one
- Delete expenses (with permission checks)

### Groups
- Create expense groups
- Add/remove members
- View group balances
- Group expense tracking

### Settlements
- Record payments between users
- Track settlements in groups
- Balance calculations

### Dashboard
- View total balances
- Monthly spending charts
- Group overview
- Balance summaries

## API Endpoints

### Authentication
- `POST /api/auth/signup` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user

### Users
- `GET /api/users/current` - Get current user
- `GET /api/users/search?q=query` - Search users

### Expenses
- `GET /api/expenses?userId=xxx` - Get expenses between users
- `POST /api/expenses` - Create expense
- `DELETE /api/expenses/[id]` - Delete expense

### Groups
- `GET /api/groups` - Get user's groups
- `GET /api/groups/[id]` - Get group details and expenses
- `POST /api/groups` - Create group

### Settlements
- `POST /api/settlements` - Create settlement
- `GET /api/settlements/[type]/[id]` - Get settlement data

### Dashboard
- `GET /api/dashboard/balances` - Get user balances
- `GET /api/dashboard/groups` - Get user groups with balances
- `GET /api/dashboard/total-spent` - Get total spent this year
- `GET /api/dashboard/monthly-spending` - Get monthly spending data

## Development

```bash
# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Lint code
npm run lint
```

## License

MIT
