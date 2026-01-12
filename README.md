# AI Finance Advisor

Simple scaffold with signup/login (SQLite + JWT) and an AI finance advisor endpoint with comprehensive dashboard analytics and final reports. **All financial amounts are displayed in Indian Rupees (₹)**.

## Features

- **User Authentication**: Secure signup/login with JWT tokens
- **Multi-User Types**: Personal, Business, and Trader dashboards
- **AI Financial Advisor**: Get personalized financial advice
- **Final Reports & Insights**: Comprehensive reporting with AI-powered insights
- **Dashboard Analytics**: Real-time charts and financial metrics
- **Export Functionality**: PDF and CSV export capabilities
- **Indian Currency**: All amounts displayed in Indian Rupees (₹)

## Setup

1. Install dependencies

```bash
npm install
```

2. Copy `.env.example` to `.env` and set values (optionally set `OPENAI_API_KEY`)

3. Run

```bash
npm run dev
```

## Frontend

Open http://localhost:3000 in your browser.

## Dashboard Features

### Personal Dashboard (`/dashboard.html`)
- Personal finance tracking
- Expense categorization
- AI budget advisor
- Tax filing assistance

### Business Dashboard (`/business-dashboard.html`)
- Business financial metrics
- Cash flow monitoring
- Revenue/expense analysis
- Business tax filing

### Trading Dashboard (`/trader-dashboard.html`)
- Multi-trader type support (Individual, Forex, Stock, Startup/Prop Desk)
- Portfolio tracking
- Risk management
- Trading strategy advisor
- Tax filing for traders

### Final Reports & Insights (`/final-reports.html`)
- Executive summary with key metrics
- Interactive charts and visualizations
- AI-powered insights and recommendations
- Export to PDF/CSV
- User-type specific analytics

## API Endpoints

### Authentication
- `POST /api/auth/signup` - User registration
- `POST /api/auth/login` - User login
- `GET /api/user/profile` - Get user profile

### AI Advisor
- `POST /api/advice` - Get AI financial advice

### Final Reports
- `GET /api/reports/summary` - Get financial summary
- `GET /api/reports/insights` - Get AI insights
- `GET /api/reports/charts` - Get chart data
- `POST /api/reports/export` - Export reports

## Notes

- If `OPENAI_API_KEY` is not provided, the `/api/advice` endpoint returns fallback generic guidance.
- This is a minimal scaffold; consider production hardening (rate limits, input validation, HTTPS).
- All financial data is currently mock data for demonstration purposes.
- Charts are powered by Chart.js for interactive visualizations.
- **Currency**: All amounts are displayed in Indian Rupees (₹) with Indian number formatting.
