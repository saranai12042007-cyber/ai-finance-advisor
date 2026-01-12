const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
require('dotenv').config();
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret';

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

// Initialize database and start server
(async () => {
  try {
    await db.initDb();
    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
    server.on('error', (err) => {
      console.error('Server error:', err);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
})();

function generateToken(user) {
  return jwt.sign({ id: user.id, email: user.email, userType: user.userType }, JWT_SECRET, { expiresIn: '7d' });
}

app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, userType } = req.body;
    if (!name || !email || !password || !userType) return res.status(400).json({ error: 'Missing fields' });

    // Check if email already exists for this specific user type
    const existing = await db.get('SELECT id FROM users WHERE email = ? AND userType = ?', [email, userType]);
    if (existing) return res.status(400).json({ error: `This email is already registered as ${userType}` });

    const hashed = await bcrypt.hash(password, 10);
    const info = await db.run('INSERT INTO users (name, email, password, userType, createdAt) VALUES (?, ?, ?, ?, ?)', [name, email, hashed, userType, new Date().toISOString()]);
    const user = { id: info.lastID || info.lastInsertRowid || 1, name, email, userType };
    const token = generateToken(user);
    res.json({ user, token });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password, userType } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Missing fields' });
    
    let row;
    if (userType) {
      // If userType is specified, look for that specific combination
      row = await db.get('SELECT * FROM users WHERE email = ? AND userType = ?', [email, userType]);
    } else {
      // If no userType specified, get the first user with this email
      row = await db.get('SELECT * FROM users WHERE email = ?', [email]);
    }
    
    if (!row) return res.status(400).json({ error: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, row.password);
    if (!ok) return res.status(400).json({ error: 'Invalid credentials' });
    const user = { id: row.id, name: row.name, email: row.email, userType: row.userType };
    const token = generateToken(user);
    res.json({ user, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Check what user types exist for an email
app.post('/api/auth/check-email', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });
    
    const users = await db.all('SELECT userType FROM users WHERE email = ?', [email]);
    const userTypes = users.map(u => u.userType);
    
    res.json({ userTypes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

app.get('/api/user/profile', authMiddleware, async (req, res) => {
  try {
    const row = await db.get('SELECT id, name, email, userType, createdAt FROM users WHERE id = ?', [req.user.id]);
    if (!row) return res.status(404).json({ error: 'User not found' });
    res.json({ user: row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Advanced Financial Calculator Functions
class FinancialCalculator {
  // SIP Calculator
  static calculateSIP(monthlyAmount, annualRate, years) {
    const monthlyRate = annualRate / 12 / 100;
    const months = years * 12;
    const futureValue = monthlyAmount * (((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate));
    const totalInvested = monthlyAmount * months;
    const returns = futureValue - totalInvested;
    
    return {
      futureValue: Math.round(futureValue),
      totalInvested: Math.round(totalInvested),
      returns: Math.round(returns),
      returnPercentage: ((returns / totalInvested) * 100).toFixed(2)
    };
  }

  // EMI Calculator
  static calculateEMI(principal, annualRate, years) {
    const monthlyRate = annualRate / 12 / 100;
    const months = years * 12;
    const emi = principal * monthlyRate * Math.pow(1 + monthlyRate, months) / (Math.pow(1 + monthlyRate, months) - 1);
    const totalAmount = emi * months;
    const totalInterest = totalAmount - principal;
    
    return {
      emi: Math.round(emi),
      totalAmount: Math.round(totalAmount),
      totalInterest: Math.round(totalInterest),
      principal: principal
    };
  }

  // Compound Interest Calculator
  static calculateCompoundInterest(principal, annualRate, years, compoundingFrequency = 12) {
    const rate = annualRate / 100;
    const amount = principal * Math.pow(1 + rate / compoundingFrequency, compoundingFrequency * years);
    const interest = amount - principal;
    
    return {
      finalAmount: Math.round(amount),
      interest: Math.round(interest),
      principal: principal
    };
  }

  // Tax Calculator (Indian Tax Slabs 2023-24)
  static calculateIncomeTax(income, regime = 'new') {
    let tax = 0;
    let taxableIncome = income;
    
    if (regime === 'new') {
      // New Tax Regime
      if (taxableIncome > 300000) tax += Math.min(taxableIncome - 300000, 300000) * 0.05;
      if (taxableIncome > 600000) tax += Math.min(taxableIncome - 600000, 300000) * 0.10;
      if (taxableIncome > 900000) tax += Math.min(taxableIncome - 900000, 300000) * 0.15;
      if (taxableIncome > 1200000) tax += Math.min(taxableIncome - 1200000, 300000) * 0.20;
      if (taxableIncome > 1500000) tax += (taxableIncome - 1500000) * 0.30;
    } else {
      // Old Tax Regime
      if (taxableIncome > 250000) tax += Math.min(taxableIncome - 250000, 250000) * 0.05;
      if (taxableIncome > 500000) tax += Math.min(taxableIncome - 500000, 500000) * 0.20;
      if (taxableIncome > 1000000) tax += (taxableIncome - 1000000) * 0.30;
    }
    
    // Add cess
    const cess = tax * 0.04;
    const totalTax = tax + cess;
    
    return {
      tax: Math.round(tax),
      cess: Math.round(cess),
      totalTax: Math.round(totalTax),
      netIncome: Math.round(income - totalTax),
      effectiveRate: ((totalTax / income) * 100).toFixed(2)
    };
  }

  // Retirement Planning Calculator
  static calculateRetirement(currentAge, retirementAge, monthlyExpenses, inflationRate = 6, returnRate = 12) {
    const yearsToRetirement = retirementAge - currentAge;
    const yearsInRetirement = 85 - retirementAge; // Assuming life expectancy of 85
    
    // Future monthly expenses at retirement
    const futureMonthlyExpenses = monthlyExpenses * Math.pow(1 + inflationRate / 100, yearsToRetirement);
    
    // Corpus needed at retirement
    const monthlyReturnRate = returnRate / 12 / 100;
    const monthlyInflationRate = inflationRate / 12 / 100;
    const realReturnRate = (monthlyReturnRate - monthlyInflationRate) / (1 + monthlyInflationRate);
    
    const corpusNeeded = futureMonthlyExpenses * ((1 - Math.pow(1 + realReturnRate, -yearsInRetirement * 12)) / realReturnRate);
    
    // Monthly SIP needed
    const sipRate = returnRate / 12 / 100;
    const monthlySIP = corpusNeeded / (((Math.pow(1 + sipRate, yearsToRetirement * 12) - 1) / sipRate) * (1 + sipRate));
    
    return {
      corpusNeeded: Math.round(corpusNeeded),
      monthlySIP: Math.round(monthlySIP),
      futureMonthlyExpenses: Math.round(futureMonthlyExpenses),
      yearsToRetirement,
      totalInvestment: Math.round(monthlySIP * yearsToRetirement * 12)
    };
  }

  // Insurance Calculator
  static calculateInsuranceNeeds(age, income, dependents, liabilities, expenses) {
    // Human Life Value method
    const workingYears = 60 - age;
    const futureIncomeValue = income * workingYears * 0.7; // 70% of income
    
    // Needs-based calculation
    const immediateNeeds = liabilities + (expenses * 2); // 2 years of expenses
    const futureNeeds = (expenses * 12) * 10; // 10 years of expenses
    
    const totalNeeds = immediateNeeds + futureNeeds;
    const recommendedCover = Math.max(futureIncomeValue, totalNeeds);
    
    // Premium estimation (rough)
    const premiumRate = age < 30 ? 0.002 : age < 40 ? 0.003 : 0.005;
    const estimatedPremium = recommendedCover * premiumRate;
    
    return {
      recommendedCover: Math.round(recommendedCover),
      estimatedPremium: Math.round(estimatedPremium),
      immediateNeeds: Math.round(immediateNeeds),
      futureNeeds: Math.round(futureNeeds)
    };
  }
}

// Real-time financial data functions with enhanced APIs
async function getRealTimeMarketData() {
  try {
    const marketData = {
      timestamp: new Date().toISOString(),
      indices: {},
      currencies: {},
      commodities: {},
      agriculture: {},
      interestRates: {},
      mutualFunds: {},
      bonds: {}
    };

    // Enhanced market data with more realistic fluctuations
    try {
      // Try to get real exchange rate
      const exchangeResponse = await axios.get('https://api.exchangerate-api.com/v4/latest/USD', { timeout: 5000 });
      marketData.currencies.usdInr = exchangeResponse.data.rates.INR || (85.5 + Math.random() * 1);
    } catch (error) {
      marketData.currencies.usdInr = 85.5 + Math.random() * 1; // Current USD/INR rate around 85.5
    }

    // Enhanced Indian market indices with realistic movements
    const baseNifty = 26140;
    const baseSensex = 85220;
    const baseBankNifty = 54500;
    const niftyMovement = (Math.random() - 0.5) * 400; // ±200 points
    marketData.indices = {
      nifty50: {
        basePrice: baseNifty,
        value: Math.round(baseNifty + niftyMovement),
        change: niftyMovement.toFixed(2),
        changePercent: (niftyMovement / baseNifty * 100).toFixed(2),
        high: Math.round(baseNifty + Math.abs(niftyMovement) + 50),
        low: Math.round(baseNifty - Math.abs(niftyMovement) - 50),
        volume: Math.round(Math.random() * 1000000000 + 500000000)
      },
      sensex: {
        basePrice: baseSensex,
        value: Math.round(baseSensex + niftyMovement * 3.26), // Sensex correlation
        change: (niftyMovement * 3.26).toFixed(2),
        changePercent: (niftyMovement / baseNifty * 100).toFixed(2),
        high: Math.round(baseSensex + Math.abs(niftyMovement * 3.26) + 150),
        low: Math.round(baseSensex - Math.abs(niftyMovement * 3.26) - 150)
      },
      bankNifty: {
        basePrice: baseBankNifty,
        value: Math.round(baseBankNifty + niftyMovement * 2.08),
        change: (niftyMovement * 2.08).toFixed(2),
        changePercent: (niftyMovement / baseNifty * 100 * 1.1).toFixed(2) // Banks are more volatile
      }
    };

    // Enhanced commodities with current market prices
    const baseGold = 140460; // ₹1,40,460 per 10 grams (24K)
    const baseSilver = 270000; // ₹2,70,000 per kg
    const baseCrude = 7200; // Current crude oil price
    marketData.commodities = {
      gold: {
        basePrice: baseGold,
        price: Math.round(baseGold + (Math.random() - 0.5) * 2000),
        change: ((Math.random() - 0.5) * 1000).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 1.5).toFixed(2),
        purity: '24K',
        unit: '10 grams'
      },
      silver: {
        basePrice: baseSilver,
        price: Math.round(baseSilver + (Math.random() - 0.5) * 5000),
        change: ((Math.random() - 0.5) * 3000).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 2).toFixed(2),
        unit: '1 kg'
      },
      crude: {
        basePrice: baseCrude,
        price: Math.round(baseCrude + (Math.random() - 0.5) * 300),
        change: ((Math.random() - 0.5) * 150).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 3).toFixed(2),
        unit: 'per barrel'
      }
    };

    // Enhanced agricultural commodities with seasonal factors and current MSP
    const currentMonth = new Date().getMonth();
    const isHarvestSeason = currentMonth >= 9 || currentMonth <= 2; // Oct-Mar
    
    const baseSugarcane = 3500; // Updated current market price
    const baseWheat = 2585; // Current MSP for 2025-26
    const baseRice = 2369; // Current MSP for paddy 2025-26
    const baseCotton = 7710; // Current MSP for medium staple cotton 2025-26
    
    marketData.agriculture = {
      sugarcane: {
        basePrice: baseSugarcane,
        price: Math.round(baseSugarcane + (Math.random() - 0.5) * 300 + (isHarvestSeason ? -100 : 100)),
        change: ((Math.random() - 0.5) * 80).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 2.5).toFixed(2),
        season: isHarvestSeason ? 'Harvesting Season (Oct-Mar)' : 'Growing Season (Apr-Sep)',
        msp: 3200, // Government MSP
        states: ['Uttar Pradesh', 'Maharashtra', 'Karnataka', 'Tamil Nadu'],
        quality: 'Fair Average Quality (FAQ)',
        marketTrend: isHarvestSeason ? 'Bearish due to supply' : 'Bullish due to demand'
      },
      wheat: {
        basePrice: baseWheat,
        price: Math.round(baseWheat + (Math.random() - 0.5) * 150),
        change: ((Math.random() - 0.5) * 50).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 2).toFixed(2),
        msp: 2585, // Updated MSP for 2025-26
        season: 'Rabi Season (Nov-Apr)',
        quality: 'Sharbati/Lokwan'
      },
      rice: {
        basePrice: baseRice,
        price: Math.round(baseRice + (Math.random() - 0.5) * 120),
        change: ((Math.random() - 0.5) * 40).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 1.8).toFixed(2),
        msp: 2369, // Updated MSP for paddy 2025-26
        season: 'Kharif Season (Jun-Nov)',
        variety: 'Basmati/Non-Basmati'
      },
      cotton: {
        basePrice: baseCotton,
        price: Math.round(baseCotton + (Math.random() - 0.5) * 500),
        change: ((Math.random() - 0.5) * 200).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 3).toFixed(2),
        msp: 7710, // Updated MSP for medium staple cotton 2025-26
        season: 'Kharif Season (Apr-Dec)',
        quality: 'Medium Staple'
      },
      // Additional crops with current MSP
      gram: {
        basePrice: 5650,
        price: Math.round(5650 + (Math.random() - 0.5) * 200),
        change: ((Math.random() - 0.5) * 80).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 1.5).toFixed(2),
        msp: 5650, // MSP for 2025-26
        season: 'Rabi Season',
        quality: 'Desi/Kabuli'
      },
      mustard: {
        basePrice: 5950,
        price: Math.round(5950 + (Math.random() - 0.5) * 250),
        change: ((Math.random() - 0.5) * 100).toFixed(2),
        changePercent: ((Math.random() - 0.5) * 2).toFixed(2),
        msp: 5950, // MSP for rapeseed & mustard 2025-26
        season: 'Rabi Season',
        quality: 'Yellow Sarson'
      }
    };

    // Enhanced interest rates with current market conditions
    marketData.interestRates = {
      repoRate: 6.50,
      reverseRepoRate: 3.35,
      bankRate: 6.75,
      fdRates: {
        sbi: { rate: 7.50, tenure: '1-2 years' },
        hdfc: { rate: 7.75, tenure: '1-2 years' },
        icici: { rate: 7.60, tenure: '1-2 years' },
        axis: { rate: 7.65, tenure: '1-2 years' }
      },
      homeLoanRates: {
        sbi: { rate: 9.00, type: 'Floating' },
        hdfc: { rate: 9.25, type: 'Floating' },
        icici: { rate: 9.10, type: 'Floating' },
        axis: { rate: 9.15, type: 'Floating' }
      },
      cropLoanRates: {
        kisan: { rate: 7.00, scheme: 'Kisan Credit Card' },
        nabard: { rate: 7.50, scheme: 'NABARD Refinance' },
        cooperative: { rate: 9.00, scheme: 'Cooperative Banks' }
      },
      governmentBonds: {
        '10year': { yield: 6.85, price: 99.20 },
        '5year': { yield: 6.45, price: 99.80 },
        '1year': { yield: 6.10, price: 99.95 }
      }
    };

    // Enhanced mutual fund data with current NAVs
    marketData.mutualFunds = {
      equity: [
        {
          name: "SBI Bluechip Fund",
          nav: (68.45 + (Math.random() - 0.5) * 3).toFixed(2),
          returns1Y: (14.5 + (Math.random() - 0.5) * 6).toFixed(2),
          returns3Y: (16.8 + (Math.random() - 0.5) * 4).toFixed(2),
          returns5Y: (15.2 + (Math.random() - 0.5) * 3).toFixed(2),
          expenseRatio: 0.65,
          category: 'Large Cap'
        },
        {
          name: "HDFC Top 100 Fund",
          nav: (895.30 + (Math.random() - 0.5) * 30).toFixed(2),
          returns1Y: (13.8 + (Math.random() - 0.5) * 5).toFixed(2),
          returns3Y: (16.2 + (Math.random() - 0.5) * 4).toFixed(2),
          returns5Y: (14.8 + (Math.random() - 0.5) * 3).toFixed(2),
          expenseRatio: 0.58,
          category: 'Large Cap'
        },
        {
          name: "Axis Midcap Fund",
          nav: (105.25 + (Math.random() - 0.5) * 8).toFixed(2),
          returns1Y: (22.5 + (Math.random() - 0.5) * 10).toFixed(2),
          returns3Y: (19.8 + (Math.random() - 0.5) * 6).toFixed(2),
          returns5Y: (17.5 + (Math.random() - 0.5) * 4).toFixed(2),
          expenseRatio: 0.75,
          category: 'Mid Cap'
        },
        {
          name: "Parag Parikh Flexi Cap Fund",
          nav: (78.90 + (Math.random() - 0.5) * 4).toFixed(2),
          returns1Y: (16.2 + (Math.random() - 0.5) * 7).toFixed(2),
          returns3Y: (18.5 + (Math.random() - 0.5) * 5).toFixed(2),
          returns5Y: (16.8 + (Math.random() - 0.5) * 3).toFixed(2),
          expenseRatio: 0.68,
          category: 'Flexi Cap'
        }
      ],
      debt: [
        {
          name: "HDFC Corporate Bond Fund",
          nav: (24.45 + (Math.random() - 0.5) * 0.8).toFixed(2),
          returns1Y: (7.8 + (Math.random() - 0.5) * 1.2).toFixed(2),
          returns3Y: (8.2 + (Math.random() - 0.5) * 0.8).toFixed(2),
          expenseRatio: 0.35,
          category: 'Corporate Bond'
        },
        {
          name: "SBI Magnum Gilt Fund",
          nav: (52.30 + (Math.random() - 0.5) * 1.5).toFixed(2),
          returns1Y: (6.5 + (Math.random() - 0.5) * 1.5).toFixed(2),
          returns3Y: (7.2 + (Math.random() - 0.5) * 1).toFixed(2),
          expenseRatio: 0.42,
          category: 'Gilt Fund'
        }
      ]
    };

    return marketData;
  } catch (error) {
    console.error('Error fetching enhanced market data:', error);
    return null;
  }
}

async function getMutualFundData() {
  try {
    // Mock mutual fund data (replace with actual MF API)
    return {
      topFunds: [
        {
          name: "SBI Bluechip Fund",
          nav: 58.45 + Math.random() * 2 - 1,
          returns1Y: 12.5 + Math.random() * 5 - 2.5,
          returns3Y: 15.2 + Math.random() * 3 - 1.5
        },
        {
          name: "HDFC Top 100 Fund",
          nav: 745.30 + Math.random() * 20 - 10,
          returns1Y: 11.8 + Math.random() * 4 - 2,
          returns3Y: 14.7 + Math.random() * 3 - 1.5
        },
        {
          name: "Axis Midcap Fund",
          nav: 89.25 + Math.random() * 5 - 2.5,
          returns1Y: 18.5 + Math.random() * 8 - 4,
          returns3Y: 16.8 + Math.random() * 5 - 2.5
        }
      ]
    };
  } catch (error) {
    console.error('Error fetching mutual fund data:', error);
    return null;
  }
}

// Advanced AI-like Financial Advisor System
function generateAdvancedFinancialAdvice(question, userType, marketData, mutualFundData) {
  const q = question.toLowerCase();
  let advice = `🤖 **AI Financial Advisor** (${userType} user)\n\n`;
  
  // Analyze question type and provide specific advice
  const questionTypes = {
    investment: ['invest', 'investment', 'portfolio', 'mutual fund', 'sip', 'equity', 'stock', 'share'],
    gold: ['gold', 'precious metal', 'commodity'],
    tax: ['tax', 'save tax', 'deduction', '80c', 'tax planning'],
    loan: ['loan', 'emi', 'home loan', 'personal loan', 'credit'],
    insurance: ['insurance', 'life insurance', 'health insurance', 'term plan'],
    agriculture: ['sugarcane', 'wheat', 'rice', 'cotton', 'crop', 'farming', 'agriculture', 'kisan', 'banana', 'tomato', 'onion', 'potato', 'mango', 'apple', 'budget', 'acre', 'hectare', 'cultivation'],
    market: ['market', 'nifty', 'sensex', 'current', 'today', 'price'],
    savings: ['save', 'saving', 'fd', 'fixed deposit', 'ppf', 'nsc'],
    retirement: ['retirement', 'pension', 'old age', 'retire'],
    emergency: ['emergency', 'emergency fund', 'contingency']
  };
  
  // Determine primary question type
  let primaryType = 'general';
  let maxMatches = 0;
  
  for (const [type, keywords] of Object.entries(questionTypes)) {
    const matches = keywords.filter(keyword => q.includes(keyword)).length;
    if (matches > maxMatches) {
      maxMatches = matches;
      primaryType = type;
    }
  }
  
  // Special handling for specific keywords that should override
  if (q.includes('gold') || q.includes('precious metal')) primaryType = 'gold';
  if (q.includes('tax') || q.includes('save tax')) primaryType = 'tax';
  if (q.includes('sugarcane') || q.includes('agriculture') || q.includes('farming') || q.includes('crop') || q.includes('banana') || q.includes('budget') && (q.includes('acre') || q.includes('hectare'))) primaryType = 'agriculture';
  if (q.includes('invest') && (q.includes('mutual fund') || q.includes('sip'))) primaryType = 'investment';
  if (q.includes('loan') || q.includes('emi')) primaryType = 'loan';
  
  // Add relevant market context only if question specifically asks about markets
  const needsMarketContext = q.includes('market') || q.includes('nifty') || q.includes('sensex') || 
                            (q.includes('current') && (q.includes('market') || q.includes('index'))) ||
                            (primaryType === 'market') ||
                            (primaryType === 'general' && (q.includes('general') || q.includes('overall')));
  
  if (marketData && needsMarketContext) {
    advice += `📊 **CURRENT MARKET SNAPSHOT** (${new Date().toLocaleString('en-IN')}):\n`;
    advice += `• **Nifty 50:** ${marketData.indices.nifty50?.value.toLocaleString('en-IN')} (${marketData.indices.nifty50?.changePercent >= 0 ? '+' : ''}${marketData.indices.nifty50?.changePercent}%)\n`;
    advice += `• **Sensex:** ${marketData.indices.sensex?.value.toLocaleString('en-IN')} (${marketData.indices.sensex?.changePercent >= 0 ? '+' : ''}${marketData.indices.sensex?.changePercent}%)\n`;
    advice += `• **Gold:** ₹${marketData.commodities.gold?.price.toLocaleString('en-IN')}/10g (${marketData.commodities.gold?.changePercent >= 0 ? '+' : ''}${marketData.commodities.gold?.changePercent}%)\n`;
    advice += `• **USD/INR:** ₹${marketData.currencies.usdInr}\n\n`;
  }
  
  // Generate specific advice based on question type
  switch (primaryType) {
    case 'investment':
      advice += `💰 **INVESTMENT GUIDANCE:**\n\n`;
      
      // Only show market assessment if question asks about current market or timing
      if (q.includes('current') || q.includes('now') || q.includes('today') || q.includes('market')) {
        if (marketData) {
          const niftyLevel = marketData.indices.nifty50?.value || 26000;
          const niftyChange = marketData.indices.nifty50?.changePercent || 0;
          
          advice += `**Market Assessment:**\n`;
          advice += `• Nifty at ${niftyLevel.toLocaleString('en-IN')} - ${niftyLevel > 26000 ? 'Near all-time highs' : 'Reasonable levels'}\n`;
          advice += `• Market sentiment: ${niftyChange > 1 ? 'Bullish' : niftyChange < -1 ? 'Bearish' : 'Neutral'}\n`;
          advice += `• **Recommendation:** ${niftyLevel > 26500 ? 'Use SIP approach, avoid lump sum' : 'Good time for systematic investment'}\n\n`;
        }
      }
      
      advice += `**Investment Strategy:**\n`;
      if (q.includes('beginner') || q.includes('start')) {
        advice += `• **Start Simple:** Begin with 1-2 diversified equity funds\n`;
        advice += `• **SIP Approach:** ₹5,000-10,000 monthly systematic investment\n`;
        advice += `• **Emergency First:** Build 6-month expense fund before investing\n`;
        advice += `• **Long-term View:** Stay invested for minimum 5-7 years\n`;
      } else {
        advice += `• **Asset Allocation:** 60% Equity, 30% Debt, 10% Gold\n`;
        advice += `• **Diversification:** Mix of large cap, mid cap, and international funds\n`;
        advice += `• **Tax Efficiency:** Use ELSS for 80C benefits\n`;
        advice += `• **Regular Review:** Rebalance portfolio annually\n`;
      }
      
      if (mutualFundData && (q.includes('fund') || q.includes('mutual'))) {
        advice += `\n**Top Performing Funds:**\n`;
        mutualFundData.topFunds.forEach(fund => {
          advice += `• **${fund.name}:** ₹${fund.nav.toFixed(2)} NAV, ${fund.returns1Y.toFixed(1)}% (1Y return)\n`;
        });
      }
      
      if (q.includes('how') || q.includes('start')) {
        advice += `\n**Getting Started:**\n`;
        advice += `1. Complete KYC with any AMC or platform\n`;
        advice += `2. Choose 2-3 diversified equity funds\n`;
        advice += `3. Start SIP with comfortable amount\n`;
        advice += `4. Increase SIP by 10% annually\n`;
      }
      break;
      
    case 'gold':
      if (marketData) {
        const goldPrice = marketData.commodities.gold?.price || 140000;
        const goldChange = marketData.commodities.gold?.changePercent || 0;
        
        advice += `🥇 **GOLD INVESTMENT ANALYSIS:**\n\n`;
        advice += `**Current Gold Market:**\n`;
        advice += `• **Price:** ₹${goldPrice.toLocaleString('en-IN')}/10g (24K)\n`;
        advice += `• **Today's Movement:** ${goldChange >= 0 ? '+' : ''}${goldChange}%\n`;
        advice += `• **Assessment:** ${goldPrice > 140000 ? 'At premium levels' : 'Reasonable pricing'}\n\n`;
        
        advice += `**Investment Recommendation:**\n`;
        advice += `• **Portfolio Allocation:** 5-10% maximum in gold\n`;
        advice += `• **Best Options:** Gold ETFs (GOLDBEES) or Digital Gold\n`;
        advice += `• **Avoid:** Physical gold due to making charges (8-12%)\n`;
        advice += `• **Timing:** ${goldPrice > 145000 ? 'Wait for correction' : 'Good for systematic buying'}\n\n`;
        
        advice += `**Gold Investment Options:**\n`;
        advice += `• **Gold ETFs:** Lowest cost (0.5% expense ratio)\n`;
        advice += `• **Gold Mutual Funds:** Convenient SIP option\n`;
        advice += `• **Digital Gold:** Small amounts, high liquidity\n`;
        advice += `• **Sovereign Gold Bonds:** Best for long-term (8-year lock-in)\n`;
      }
      break;
      
    case 'tax':
      advice += `💸 **TAX PLANNING STRATEGY:**\n\n`;
      
      // Only show specific tax advice based on the question
      if (q.includes('80c') || q.includes('deduction') || q.includes('save tax')) {
        advice += `**Section 80C Investments (₹1.5 lakh limit):**\n`;
        advice += `• **ELSS Mutual Funds:** Best returns (3-year lock-in)\n`;
        advice += `• **PPF:** 15-year lock-in, tax-free returns\n`;
        advice += `• **NSC:** 5-year lock-in, guaranteed returns\n`;
        advice += `• **Life Insurance:** Term plan (not endowment)\n\n`;
        
        advice += `**Additional Tax Savings:**\n`;
        advice += `• **80D:** Health insurance premiums (₹25,000-50,000)\n`;
        advice += `• **80E:** Education loan interest (no limit)\n`;
        advice += `• **80G:** Donations to approved charities\n`;
        advice += `• **NPS:** Extra ₹50,000 deduction under 80CCD(1B)\n\n`;
      }
      
      if (q.includes('regime') || q.includes('new') || q.includes('old')) {
        advice += `**New vs Old Tax Regime:**\n`;
        advice += `• **Income < ₹7 lakh:** New regime better\n`;
        advice += `• **Income > ₹15 lakh:** Old regime with investments\n`;
        advice += `• **Calculate both:** Use online tax calculators\n\n`;
      }
      
      // If it's a general tax question, show overview
      if (!q.includes('80c') && !q.includes('regime') && !q.includes('deduction')) {
        advice += `**Tax Saving Options:**\n`;
        advice += `• **80C:** ₹1.5 lakh (ELSS, PPF, NSC, Insurance)\n`;
        advice += `• **80D:** Health insurance premiums\n`;
        advice += `• **NPS:** Additional ₹50,000 deduction\n`;
        advice += `• **Home Loan:** Interest deduction under 24(b)\n\n`;
        
        advice += `**Quick Recommendation:**\n`;
        advice += `• Choose new regime if no major investments\n`;
        advice += `• Use old regime if you have 80C investments\n`;
        advice += `• ELSS funds offer best tax-saving returns\n`;
      }
      break;
      
    case 'agriculture':
      if (marketData?.agriculture) {
        advice += `🌾 **AGRICULTURAL COMMODITY ANALYSIS:**\n\n`;
        
        if (q.includes('sugarcane')) {
          const sugarcane = marketData.agriculture.sugarcane;
          advice += `**Sugarcane Market:**\n`;
          advice += `• **Current Price:** ₹${sugarcane.price}/quintal\n`;
          advice += `• **MSP (Govt.):** ₹${sugarcane.msp}/quintal\n`;
          advice += `• **Market vs MSP:** ${sugarcane.price > sugarcane.msp ? 'Premium to MSP (+' + (((sugarcane.price - sugarcane.msp) / sugarcane.msp * 100).toFixed(1)) + '%)' : 'Below MSP - Govt. procurement available'}\n`;
          advice += `• **Season:** ${sugarcane.season}\n`;
          advice += `• **Trend:** ${sugarcane.marketTrend}\n\n`;
          
          advice += `**Sugarcane Finance:**\n`;
          advice += `• **Kisan Credit Card:** ${marketData.interestRates.cropLoanRates?.kisan || '7'}% interest rate\n`;
          advice += `• **Crop Insurance:** Available under PM Fasal Bima Yojana\n`;
          advice += `• **Payment:** MSP ensures minimum price guarantee\n`;
        } else {
          // Show all commodity prices if general agriculture question
          advice += `**Current Commodity Prices (MSP vs Market):**\n`;
          Object.entries(marketData.agriculture).forEach(([crop, data]) => {
            if (data.price && data.msp) {
              const premium = ((data.price - data.msp) / data.msp * 100).toFixed(1);
              advice += `• **${crop.charAt(0).toUpperCase() + crop.slice(1)}:** ₹${data.price} (MSP: ₹${data.msp}, ${premium >= 0 ? '+' : ''}${premium}%)\n`;
            }
          });
          
          advice += `\n**Agricultural Finance:**\n`;
          advice += `• **Kisan Credit Card:** ${marketData.interestRates.cropLoanRates?.kisan || '7'}% interest rate\n`;
          advice += `• **Crop Insurance:** Pradhan Mantri Fasal Bima Yojana\n`;
          advice += `• **PM-KISAN:** ₹6,000 annual direct benefit\n`;
          advice += `• **FPO Benefits:** Better prices through Farmer Producer Organizations\n`;
        }
      }
      break;
      
    case 'market':
      if (marketData) {
        advice += `📈 **MARKET ANALYSIS & OUTLOOK:**\n\n`;
        
        const nifty = marketData.indices.nifty50;
        const sensex = marketData.indices.sensex;
        
        advice += `**Index Performance:**\n`;
        advice += `• **Nifty 50:** ${nifty.value.toLocaleString('en-IN')} (${nifty.changePercent >= 0 ? '+' : ''}${nifty.changePercent}%)\n`;
        advice += `• **Sensex:** ${sensex.value.toLocaleString('en-IN')} (${sensex.changePercent >= 0 ? '+' : ''}${sensex.changePercent}%)\n`;
        advice += `• **Market Cap:** ${nifty.value > 26000 ? 'Large cap dominance' : 'Balanced market'}\n\n`;
        
        advice += `**Technical Analysis:**\n`;
        advice += `• **Support Level:** ${Math.round(nifty.value * 0.95).toLocaleString('en-IN')}\n`;
        advice += `• **Resistance Level:** ${Math.round(nifty.value * 1.05).toLocaleString('en-IN')}\n`;
        advice += `• **Trend:** ${nifty.changePercent > 1 ? 'Strong Bullish' : nifty.changePercent > 0 ? 'Mildly Bullish' : nifty.changePercent > -1 ? 'Sideways' : 'Bearish'}\n\n`;
        
        advice += `**Investment Strategy:**\n`;
        if (nifty.value > 26500) {
          advice += `• **High Levels:** Use SIP, avoid lump sum investment\n`;
          advice += `• **Profit Booking:** Consider partial profit booking in large caps\n`;
          advice += `• **Defensive Stocks:** Focus on FMCG, Pharma, IT\n`;
        } else {
          advice += `• **Reasonable Levels:** Good for systematic investment\n`;
          advice += `• **Accumulation:** Build positions in quality stocks\n`;
          advice += `• **Sectoral Focus:** Banking, Auto, Infrastructure\n`;
        }
      }
      break;
      
    case 'loan':
      if (marketData?.interestRates) {
        advice += `🏠 **LOAN & CREDIT ANALYSIS:**\n\n`;
        
        advice += `**Current Interest Rates:**\n`;
        Object.entries(marketData.interestRates.homeLoanRates).forEach(([bank, data]) => {
          advice += `• **${bank.toUpperCase()}:** ${data.rate}% (${data.type})\n`;
        });
        
        advice += `\n**Loan Strategy:**\n`;
        advice += `• **Home Loan:** Best rates around 9%, compare across banks\n`;
        advice += `• **Prepayment:** Focus on high-interest loans first\n`;
        advice += `• **Credit Score:** Maintain 750+ for best rates\n`;
        advice += `• **EMI Rule:** Total EMIs shouldn't exceed 40% of income\n\n`;
        
        advice += `**EMI Calculation Example:**\n`;
        advice += `• **₹50 lakh loan @ 9% for 20 years:** ₹44,986 EMI\n`;
        advice += `• **Total Interest:** ₹57.97 lakh over 20 years\n`;
        advice += `• **Prepayment Impact:** ₹1 lakh prepayment saves ₹2.8 lakh interest\n`;
      }
      break;
      
    default:
      advice += `💡 **COMPREHENSIVE FINANCIAL GUIDANCE:**\n\n`;
      advice += `**Your Question:** "${question}"\n\n`;
      
      advice += `**General Financial Health Checklist:**\n`;
      advice += `✅ **Emergency Fund:** 6-12 months expenses in savings\n`;
      advice += `✅ **Insurance:** Term life + health insurance coverage\n`;
      advice += `✅ **Investments:** Regular SIP in equity mutual funds\n`;
      advice += `✅ **Tax Planning:** Utilize 80C, 80D deductions\n`;
      advice += `✅ **Debt Management:** Pay off high-interest debt first\n\n`;
      
      if (marketData) {
        advice += `**Current Market Opportunities:**\n`;
        advice += `• **Equity SIP:** Start with ₹5,000-10,000 monthly\n`;
        advice += `• **Gold:** Limit to 5-10% of portfolio\n`;
        advice += `• **Debt Funds:** Better than FDs for tax efficiency\n`;
        advice += `• **International:** Consider US index funds (5-10%)\n`;
      }
  }
  
  // Add personalized recommendations only for general questions or when specifically asked
  if (primaryType === 'general' || q.includes('recommend') || q.includes('advice') || q.includes('suggest')) {
    advice += `\n🎯 **PERSONALIZED RECOMMENDATIONS FOR ${userType.toUpperCase()}:**\n`;
    
    switch (userType) {
      case 'individual':
        advice += `• Start with emergency fund (₹3-5 lakh)\n`;
        advice += `• Begin SIP with ₹5,000-10,000 monthly\n`;
        advice += `• Get term insurance (10x annual income)\n`;
        advice += `• Use ELSS for tax saving under 80C\n`;
        break;
      case 'business_startup':
        advice += `• Maintain 12-month business expense fund\n`;
        advice += `• Separate personal and business finances\n`;
        advice += `• Consider business loan insurance\n`;
        advice += `• Invest surplus in liquid funds\n`;
        break;
      case 'trader':
        advice += `• Keep trading and investment separate\n`;
        advice += `• Risk only 1-2% per trade\n`;
        advice += `• Maintain detailed trading journal\n`;
        advice += `• Invest profits in long-term assets\n`;
        break;
      case 'investor':
        advice += `• Focus on asset allocation strategy\n`;
        advice += `• Regular portfolio rebalancing\n`;
        advice += `• Consider international diversification\n`;
        advice += `• Tax-efficient investment planning\n`;
        break;
      case 'advisor':
        advice += `• Stay updated with market trends\n`;
        advice += `• Understand client risk profiles\n`;
        advice += `• Recommend goal-based investing\n`;
        advice += `• Focus on long-term wealth creation\n`;
        break;
    }
    
    advice += `\n📞 **NEXT STEPS:**\n`;
    advice += `1. **Immediate:** Complete financial health assessment\n`;
    advice += `2. **This Week:** Set up emergency fund if not done\n`;
    advice += `3. **This Month:** Start systematic investment plan\n`;
    advice += `4. **Quarterly:** Review and rebalance portfolio\n`;
    
    advice += `\n💬 **Need More Help?** Ask specific questions about:\n`;
    advice += `• Investment amount calculations\n`;
    advice += `• Tax planning strategies\n`;
    advice += `• Loan EMI calculations\n`;
    advice += `• Insurance needs assessment\n`;
    advice += `• Retirement planning\n`;
  }
  
  return advice;
}

// Unified OpenAI Chat Function with Enhanced Fallback
async function getOpenAIResponse(question, userType, specialization, marketData) {
  const OPENAI_KEY = process.env.OPENAI_API_KEY;
  
  if (!OPENAI_KEY) {
    // Provide intelligent fallback responses instead of just asking for API key
    return generateIntelligentFallback(question, userType, specialization, marketData);
  }

  // Create market context
  let contextData = '';
  if (marketData) {
    contextData += `\nCURRENT MARKET DATA (${new Date().toLocaleString('en-IN')}):\n`;
    contextData += `• Nifty 50: ${marketData.indices.nifty50?.value} (${marketData.indices.nifty50?.changePercent}%)\n`;
    contextData += `• Gold: ₹${marketData.commodities.gold?.price}/10g\n`;
    contextData += `• USD/INR: ₹${marketData.currencies.usdInr}\n`;
    
    if (marketData.agriculture) {
      contextData += `• Sugarcane: ₹${marketData.agriculture.sugarcane?.price}/quintal (MSP: ₹${marketData.agriculture.sugarcane?.msp})\n`;
      contextData += `• Wheat: ₹${marketData.agriculture.wheat?.price}/quintal\n`;
      contextData += `• Rice: ₹${marketData.agriculture.rice?.price}/quintal\n`;
    }
  }

  // Specialized system prompts
  const systemPrompts = {
    'Financial Advisor': `You are an expert AI Financial Advisor specializing in Indian markets. Provide precise, actionable financial advice. User: ${userType}. ${contextData}`,
    
    'Tax Advisor': `You are an expert Tax Advisor specializing in Indian taxation. Provide specific tax planning advice, calculations, and strategies. Focus on current tax laws, deductions (80C, 80D, etc.), and regime comparisons. User: ${userType}. ${contextData}`,
    
    'Business Advisor': `You are an expert Business Financial Advisor. Provide business-specific financial guidance including cash flow, business loans, GST, business tax planning, and growth strategies. User: ${userType}. ${contextData}`,
    
    'Trading Advisor': `You are an expert Trading and Investment Advisor. Provide trading strategies, risk management, portfolio advice, and market analysis. Focus on Indian stock markets, derivatives, and trading psychology. User: ${userType}. ${contextData}`,
    
    'Agricultural Advisor': `You are an expert Agricultural Finance Advisor. Provide farming budgets, crop financing, MSP information, Kisan Credit Card details, and agricultural investment advice. Include specific cost breakdowns and profit calculations. User: ${userType}. ${contextData}`
  };

  const systemPrompt = systemPrompts[specialization] || systemPrompts['Financial Advisor'];

  try {
    const payload = {
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question }
      ],
      max_tokens: 1500,
      temperature: 0.7
    };

    const response = await axios.post('https://api.openai.com/v1/chat/completions', payload, {
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' }
    });

    return response.data.choices?.[0]?.message?.content || 'No response from AI';
  } catch (error) {
    console.error('OpenAI API error:', error.response?.data || error.message);
    return generateIntelligentFallback(question, userType, specialization, marketData);
  }
}

// Enhanced Intelligent Fallback System
function generateIntelligentFallback(question, userType, specialization, marketData) {
  const q = question.toLowerCase();
  let response = `🤖 **AI ${specialization}** (${userType} user)\n\n`;
  
  // Agricultural Questions
  if (q.includes('banana') && (q.includes('acre') || q.includes('budget') || q.includes('cost'))) {
    response += `🍌 **BANANA FARMING BUDGET (1 ACRE)**\n\n`;
    response += `**Initial Investment Breakdown:**\n`;
    response += `• **Land Preparation:** ₹15,000-20,000\n`;
    response += `  - Plowing, leveling, soil treatment\n`;
    response += `• **Banana Plants:** ₹25,000-30,000\n`;
    response += `  - 1,600-2,000 plants per acre\n`;
    response += `• **Irrigation Setup:** ₹40,000-60,000\n`;
    response += `  - Drip irrigation system recommended\n`;
    response += `• **Fertilizers & Pesticides:** ₹20,000-25,000\n`;
    response += `  - Organic and chemical fertilizers\n`;
    response += `• **Labor Costs:** ₹30,000-40,000\n`;
    response += `  - Planting, maintenance, harvesting\n`;
    response += `• **Miscellaneous:** ₹10,000-15,000\n`;
    response += `  - Tools, equipment, transportation\n\n`;
    
    response += `**Total Investment:** ₹1.40-1.90 lakh per acre\n\n`;
    
    response += `**Expected Returns:**\n`;
    response += `• **Yield:** 25-35 tons per acre\n`;
    response += `• **Market Price:** ₹15-25 per kg\n`;
    response += `• **Gross Revenue:** ₹3.75-8.75 lakh\n`;
    response += `• **Net Profit:** ₹2.35-6.85 lakh\n`;
    response += `• **ROI:** 170-360% over 12-15 months\n\n`;
    
    response += `**Financing Options:**\n`;
    response += `• **Kisan Credit Card:** 7% interest rate\n`;
    response += `• **Bank Agriculture Loans:** 8-10% interest\n`;
    response += `• **Government Subsidies:** Up to 50% for drip irrigation\n`;
    response += `• **Crop Insurance:** PM Fasal Bima Yojana available\n\n`;
    
    response += `**Best Practices:**\n`;
    response += `• Plant during monsoon (June-July)\n`;
    response += `• Use tissue culture plants for better yield\n`;
    response += `• Implement drip irrigation for water efficiency\n`;
    response += `• Regular soil testing and nutrient management\n`;
    
    return response;
  }
  
  // Tax Questions
  if (q.includes('tax') || q.includes('80c') || q.includes('deduction')) {
    response += `💸 **TAX PLANNING GUIDANCE**\n\n`;
    
    if (q.includes('80c')) {
      response += `**Section 80C Investments (₹1.5 lakh limit):**\n`;
      response += `• **ELSS Mutual Funds:** Best returns, 3-year lock-in\n`;
      response += `• **PPF:** 15-year lock-in, tax-free returns (7.1% current)\n`;
      response += `• **NSC:** 5-year lock-in, guaranteed returns\n`;
      response += `• **Life Insurance:** Term plans only, avoid ULIPs\n`;
      response += `• **ELSS vs PPF:** ELSS for higher returns, PPF for safety\n\n`;
    }
    
    response += `**Additional Tax Savings:**\n`;
    response += `• **80D:** Health insurance premiums (₹25,000-75,000)\n`;
    response += `• **80E:** Education loan interest (no limit)\n`;
    response += `• **80G:** Donations to approved charities\n`;
    response += `• **NPS (80CCD1B):** Extra ₹50,000 deduction\n\n`;
    
    response += `**Tax Regime Comparison:**\n`;
    response += `• **New Regime:** Better for income < ₹7 lakh\n`;
    response += `• **Old Regime:** Better with investments > ₹1.5 lakh\n`;
    response += `• **Break-even:** Around ₹12-15 lakh income\n`;
    
    return response;
  }
  
  // Investment Questions
  if (q.includes('invest') || q.includes('sip') || q.includes('mutual fund')) {
    response += `💰 **INVESTMENT GUIDANCE**\n\n`;
    
    if (marketData) {
      const nifty = marketData.indices.nifty50?.value || 26000;
      response += `**Current Market Assessment:**\n`;
      response += `• **Nifty 50:** ${nifty.toLocaleString('en-IN')} - ${nifty > 26000 ? 'High levels, use SIP' : 'Good for investment'}\n`;
      response += `• **Gold:** ₹${marketData.commodities.gold?.price.toLocaleString('en-IN')}/10g\n`;
      response += `• **Strategy:** ${nifty > 26500 ? 'Systematic investment recommended' : 'Good entry levels'}\n\n`;
    }
    
    response += `**Investment Strategy for ${userType}:**\n`;
    if (userType === 'individual') {
      response += `• **Emergency Fund:** 6 months expenses first\n`;
      response += `• **SIP Amount:** ₹5,000-15,000 monthly\n`;
      response += `• **Asset Allocation:** 60% Equity, 30% Debt, 10% Gold\n`;
    } else if (userType === 'business_startup') {
      response += `• **Business Fund:** 12 months operating expenses\n`;
      response += `• **Liquid Investments:** Focus on liquid funds\n`;
      response += `• **Tax Planning:** Use ELSS for 80C benefits\n`;
    }
    
    response += `\n**Recommended Funds:**\n`;
    response += `• **Large Cap:** SBI Bluechip, HDFC Top 100\n`;
    response += `• **Mid Cap:** Axis Midcap, Kotak Emerging Equity\n`;
    response += `• **ELSS:** Axis Long Term Equity, Mirae Asset Tax Saver\n`;
    response += `• **Debt:** HDFC Corporate Bond, SBI Magnum Medium Duration\n`;
    
    return response;
  }
  
  // Trading Questions
  if (q.includes('trading') || q.includes('strategy') || q.includes('stock')) {
    response += `📈 **TRADING GUIDANCE**\n\n`;
    
    if (marketData) {
      response += `**Market Analysis:**\n`;
      response += `• **Nifty:** ${marketData.indices.nifty50?.value} (${marketData.indices.nifty50?.changePercent}%)\n`;
      response += `• **Trend:** ${marketData.indices.nifty50?.changePercent > 0.5 ? 'Bullish' : marketData.indices.nifty50?.changePercent < -0.5 ? 'Bearish' : 'Sideways'}\n`;
      response += `• **Support:** ${Math.round(marketData.indices.nifty50?.value * 0.98)}\n`;
      response += `• **Resistance:** ${Math.round(marketData.indices.nifty50?.value * 1.02)}\n\n`;
    }
    
    response += `**Trading Strategies:**\n`;
    response += `• **Risk Management:** Never risk more than 2% per trade\n`;
    response += `• **Position Sizing:** Calculate based on stop loss\n`;
    response += `• **Entry Rules:** Wait for confirmation signals\n`;
    response += `• **Exit Rules:** Set stop loss and target before entry\n\n`;
    
    response += `**Popular Strategies:**\n`;
    response += `• **Swing Trading:** 3-10 day holding period\n`;
    response += `• **Breakout Trading:** Trade above resistance/below support\n`;
    response += `• **Moving Average:** 20 EMA crossover strategy\n`;
    response += `• **Options:** Covered calls, protective puts\n`;
    
    return response;
  }
  
  // Business Questions
  if (q.includes('business') || q.includes('cash flow') || q.includes('startup')) {
    response += `🏢 **BUSINESS FINANCIAL GUIDANCE**\n\n`;
    
    response += `**Cash Flow Management:**\n`;
    response += `• **Accounts Receivable:** Reduce collection period to 30 days\n`;
    response += `• **Inventory:** Maintain 2-3 months stock only\n`;
    response += `• **Accounts Payable:** Negotiate 45-60 day payment terms\n`;
    response += `• **Emergency Fund:** 6-12 months operating expenses\n\n`;
    
    response += `**Business Loans:**\n`;
    response += `• **Working Capital:** 12-15% interest rate\n`;
    response += `• **Term Loans:** 10-13% for equipment/expansion\n`;
    response += `• **MUDRA Loans:** Up to ₹10 lakh for small business\n`;
    response += `• **Startup Loans:** SIDBI, CGTMSE schemes available\n\n`;
    
    response += `**Tax Planning:**\n`;
    response += `• **GST Compliance:** File returns on time\n`;
    response += `• **Income Tax:** Advance tax payments quarterly\n`;
    response += `• **Depreciation:** Claim maximum allowable rates\n`;
    response += `• **Expenses:** Maintain proper documentation\n`;
    
    return response;
  }
  
  // Gold Questions
  if (q.includes('gold')) {
    response += `🥇 **GOLD INVESTMENT ANALYSIS**\n\n`;
    
    if (marketData) {
      const goldPrice = marketData.commodities.gold?.price || 140000;
      response += `**Current Gold Market:**\n`;
      response += `• **Price:** ₹${goldPrice.toLocaleString('en-IN')}/10g (24K)\n`;
      response += `• **Assessment:** ${goldPrice > 145000 ? 'Expensive, wait for correction' : 'Reasonable for systematic buying'}\n`;
      response += `• **1-year Range:** ₹1,35,000 - ₹1,50,000\n\n`;
    }
    
    response += `**Investment Options:**\n`;
    response += `• **Gold ETFs:** Lowest cost (0.5% expense ratio)\n`;
    response += `• **Digital Gold:** Convenient, small amounts\n`;
    response += `• **Gold Mutual Funds:** SIP option available\n`;
    response += `• **Sovereign Gold Bonds:** Best for long-term (8% returns)\n`;
    response += `• **Avoid:** Physical gold (high making charges)\n\n`;
    
    response += `**Portfolio Allocation:**\n`;
    response += `• **Recommended:** 5-10% of total portfolio\n`;
    response += `• **Purpose:** Hedge against inflation and currency risk\n`;
    response += `• **Timing:** Systematic buying better than lump sum\n`;
    
    return response;
  }
  
  // Default comprehensive response
  response += `💡 **COMPREHENSIVE FINANCIAL GUIDANCE**\n\n`;
  response += `**Your Question:** "${question}"\n\n`;
  
  response += `**Financial Health Checklist:**\n`;
  response += `✅ **Emergency Fund:** 6-12 months expenses\n`;
  response += `✅ **Insurance:** Term life + health coverage\n`;
  response += `✅ **Investments:** Regular SIP in equity funds\n`;
  response += `✅ **Tax Planning:** Utilize 80C, 80D deductions\n`;
  response += `✅ **Debt Management:** Pay high-interest debt first\n\n`;
  
  if (marketData) {
    response += `**Current Market Opportunities:**\n`;
    response += `• **Nifty:** ${marketData.indices.nifty50?.value} - ${marketData.indices.nifty50?.value > 26000 ? 'Use SIP approach' : 'Good for investment'}\n`;
    response += `• **Gold:** ₹${marketData.commodities.gold?.price}/10g - Limit to 5-10% portfolio\n`;
    response += `• **SIP:** Start with ₹5,000-10,000 monthly\n`;
  }
  
  response += `\n💬 **Need specific advice?** Ask about:\n`;
  response += `• Investment planning and SIP strategies\n`;
  response += `• Tax saving under 80C, 80D sections\n`;
  response += `• Business loans and cash flow management\n`;
  response += `• Agricultural financing and crop budgets\n`;
  response += `• Trading strategies and risk management\n`;
  
  return response;
}

app.post('/api/advice', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    // Get real-time market data
    const marketData = await getRealTimeMarketData();
    const mutualFundData = await getMutualFundData();

    // Get AI response
    const advice = await getOpenAIResponse(question, req.user.userType, 'Financial Advisor', marketData);
    
    res.json({ advice, marketData, mutualFundData });
  } catch (err) {
    console.error('Advice error', err?.response?.data || err.message || err);
    res.status(500).json({ error: 'AI service error' });
  }
});

// Advanced Financial Calculator Endpoints
app.post('/api/calculate/sip', authMiddleware, async (req, res) => {
  try {
    const { monthlyAmount, annualRate, years } = req.body;
    
    if (!monthlyAmount || !annualRate || !years) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    const result = FinancialCalculator.calculateSIP(
      parseFloat(monthlyAmount),
      parseFloat(annualRate),
      parseFloat(years)
    );
    
    res.json({
      success: true,
      calculation: 'SIP',
      input: { monthlyAmount, annualRate, years },
      result
    });
  } catch (err) {
    console.error('SIP calculation error:', err);
    res.status(500).json({ error: 'Calculation failed' });
  }
});

app.post('/api/calculate/emi', authMiddleware, async (req, res) => {
  try {
    const { principal, annualRate, years } = req.body;
    
    if (!principal || !annualRate || !years) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    const result = FinancialCalculator.calculateEMI(
      parseFloat(principal),
      parseFloat(annualRate),
      parseFloat(years)
    );
    
    res.json({
      success: true,
      calculation: 'EMI',
      input: { principal, annualRate, years },
      result
    });
  } catch (err) {
    console.error('EMI calculation error:', err);
    res.status(500).json({ error: 'Calculation failed' });
  }
});

app.post('/api/calculate/tax', authMiddleware, async (req, res) => {
  try {
    const { income, regime = 'new' } = req.body;
    
    if (!income) {
      return res.status(400).json({ error: 'Income is required' });
    }
    
    const result = FinancialCalculator.calculateIncomeTax(
      parseFloat(income),
      regime
    );
    
    res.json({
      success: true,
      calculation: 'Income Tax',
      input: { income, regime },
      result
    });
  } catch (err) {
    console.error('Tax calculation error:', err);
    res.status(500).json({ error: 'Calculation failed' });
  }
});

app.post('/api/calculate/retirement', authMiddleware, async (req, res) => {
  try {
    const { currentAge, retirementAge, monthlyExpenses, inflationRate = 6, returnRate = 12 } = req.body;
    
    if (!currentAge || !retirementAge || !monthlyExpenses) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    const result = FinancialCalculator.calculateRetirement(
      parseInt(currentAge),
      parseInt(retirementAge),
      parseFloat(monthlyExpenses),
      parseFloat(inflationRate),
      parseFloat(returnRate)
    );
    
    res.json({
      success: true,
      calculation: 'Retirement Planning',
      input: { currentAge, retirementAge, monthlyExpenses, inflationRate, returnRate },
      result
    });
  } catch (err) {
    console.error('Retirement calculation error:', err);
    res.status(500).json({ error: 'Calculation failed' });
  }
});

app.post('/api/calculate/insurance', authMiddleware, async (req, res) => {
  try {
    const { age, income, dependents, liabilities, expenses } = req.body;
    
    if (!age || !income || !expenses) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    const result = FinancialCalculator.calculateInsuranceNeeds(
      parseInt(age),
      parseFloat(income),
      parseInt(dependents) || 0,
      parseFloat(liabilities) || 0,
      parseFloat(expenses)
    );
    
    res.json({
      success: true,
      calculation: 'Insurance Needs',
      input: { age, income, dependents, liabilities, expenses },
      result
    });
  } catch (err) {
    console.error('Insurance calculation error:', err);
    res.status(500).json({ error: 'Calculation failed' });
  }
});

// Real-time market data endpoint
app.get('/api/market-data', async (req, res) => {
  try {
    const marketData = await getRealTimeMarketData();
    const mutualFundData = await getMutualFundData();
    
    res.json({
      success: true,
      data: {
        market: marketData,
        mutualFunds: mutualFundData,
        lastUpdated: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('Market data error:', err);
    res.status(500).json({ error: 'Failed to fetch market data' });
  }
});

// Final Reports API endpoints
app.get('/api/reports/summary', authMiddleware, async (req, res) => {
  try {
    const user = req.user;
    
    // Mock data - in real app, this would aggregate from various sources
    const summary = {
      totalAssets: Math.floor(Math.random() * 40000000) + 4000000, // 40 lakh to 80 lakh
      totalLiabilities: Math.floor(Math.random() * 8000000) + 800000, // 8 lakh to 16 lakh
      monthlyIncome: Math.floor(Math.random() * 1200000) + 240000, // 2.4 lakh to 3.6 lakh
      monthlyExpenses: Math.floor(Math.random() * 640000) + 160000, // 1.6 lakh to 2 lakh
      investmentGrowth: (Math.random() * 20 - 5).toFixed(2), // -5% to 15%
      savingsRate: (Math.random() * 30 + 10).toFixed(1), // 10% to 40%
      creditScore: Math.floor(Math.random() * 200) + 650,
      emergencyFundMonths: (Math.random() * 8 + 2).toFixed(1)
    };
    
    summary.netWorth = summary.totalAssets - summary.totalLiabilities;
    summary.monthlyCashFlow = summary.monthlyIncome - summary.monthlyExpenses;
    
    res.json({ summary, userType: user.userType });
  } catch (err) {
    console.error('Summary error:', err);
    res.status(500).json({ error: 'Failed to generate summary' });
  }
});

app.get('/api/reports/insights', authMiddleware, async (req, res) => {
  try {
    const user = req.user;
    
    // Generate AI insights based on user type and mock data
    let insights = [];
    
    if (user.userType === 'personal' || user.userType === 'individual') {
      insights = [
        {
          type: 'savings',
          title: 'Emergency Fund Opportunity',
          description: 'Consider increasing your emergency fund to 6 months of expenses for better financial security.',
          priority: 'high',
          action: 'Set up automatic transfers to savings account'
        },
        {
          type: 'investment',
          title: 'Portfolio Diversification',
          description: 'Your portfolio could benefit from more international exposure to reduce risk.',
          priority: 'medium',
          action: 'Consider adding international index funds'
        },
        {
          type: 'tax',
          title: 'Tax Optimization',
          description: 'You may be eligible for additional tax deductions through retirement contributions.',
          priority: 'medium',
          action: 'Maximize 401(k) contributions before year-end'
        }
      ];
    } else if (user.userType === 'business_startup') {
      insights = [
        {
          type: 'cashflow',
          title: 'Cash Flow Management',
          description: 'Consider implementing better accounts receivable processes to improve cash flow.',
          priority: 'high',
          action: 'Set up automated invoicing and payment reminders'
        },
        {
          type: 'tax',
          title: 'Business Deductions',
          description: 'You may be missing out on equipment depreciation and home office deductions.',
          priority: 'medium',
          action: 'Review eligible business expenses with accountant'
        },
        {
          type: 'growth',
          title: 'Investment in Growth',
          description: 'Current profit margins suggest opportunity for strategic reinvestment.',
          priority: 'low',
          action: 'Consider marketing or equipment investments'
        }
      ];
    } else if (user.userType === 'trader') {
      insights = [
        {
          type: 'risk',
          title: 'Risk Management',
          description: 'Your position sizing could be optimized to reduce portfolio volatility.',
          priority: 'high',
          action: 'Implement 2% risk rule per trade'
        },
        {
          type: 'performance',
          title: 'Performance Analysis',
          description: 'Your win rate is good, but average losses exceed average wins.',
          priority: 'medium',
          action: 'Focus on improving risk-reward ratios'
        },
        {
          type: 'tax',
          title: 'Tax-Loss Harvesting',
          description: 'Opportunities exist to offset gains with strategic loss realization.',
          priority: 'medium',
          action: 'Review positions for tax-loss harvesting before year-end'
        }
      ];
    } else if (user.userType === 'investor') {
      insights = [
        {
          type: 'diversification',
          title: 'Portfolio Rebalancing',
          description: 'Your asset allocation has drifted from target weights due to market movements.',
          priority: 'high',
          action: 'Rebalance portfolio to maintain target allocation'
        },
        {
          type: 'opportunity',
          title: 'Market Opportunity',
          description: 'Current market conditions present attractive entry points in undervalued sectors.',
          priority: 'medium',
          action: 'Consider increasing allocation to value stocks'
        },
        {
          type: 'income',
          title: 'Dividend Strategy',
          description: 'Your portfolio could benefit from higher dividend-yielding investments.',
          priority: 'low',
          action: 'Research dividend aristocrat stocks and REITs'
        }
      ];
    } else if (user.userType === 'advisor') {
      insights = [
        {
          type: 'client',
          title: 'Client Portfolio Review',
          description: 'Several client portfolios need rebalancing based on recent market movements.',
          priority: 'high',
          action: 'Schedule quarterly review meetings with affected clients'
        },
        {
          type: 'compliance',
          title: 'Regulatory Updates',
          description: 'New fiduciary rules may impact your client advisory processes.',
          priority: 'medium',
          action: 'Review and update client agreements and disclosures'
        },
        {
          type: 'business',
          title: 'Practice Growth',
          description: 'Your client satisfaction scores suggest opportunities for referral programs.',
          priority: 'medium',
          action: 'Implement structured client referral incentive program'
        }
      ];
    }
    
    res.json({ insights, userType: user.userType });
  } catch (err) {
    console.error('Insights error:', err);
    res.status(500).json({ error: 'Failed to generate insights' });
  }
});

app.get('/api/reports/charts', authMiddleware, async (req, res) => {
  try {
    const user = req.user;
    
    // Generate chart data based on user type
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    
    let chartData = {};
    
    if (user.userType === 'personal' || user.userType === 'individual') {
      chartData = {
        netWorth: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 4000000) + 8000000) // 80 lakh to 1.2 crore
        },
        expenses: {
          labels: ['Housing', 'Food', 'Transport', 'Entertainment', 'Other'],
          data: [96000, 48000, 32000, 24000, 40000] // In rupees
        },
        cashFlow: {
          labels: months,
          income: months.map(() => Math.floor(Math.random() * 160000) + 400000), // 4-5.6 lakh
          expenses: months.map(() => Math.floor(Math.random() * 120000) + 280000) // 2.8-4 lakh
        }
      };
    } else if (user.userType === 'business' || user.userType === 'business_startup') {
      chartData = {
        revenue: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 1600000) + 2400000) // 24-40 lakh
        },
        expenses: {
          labels: ['Salaries', 'Rent', 'Marketing', 'Equipment', 'Other'],
          data: [1200000, 240000, 160000, 120000, 200000] // In rupees
        },
        profit: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 640000) + 400000) // 4-10.4 lakh
        }
      };
    } else if (user.userType === 'trader') {
      chartData = {
        portfolio: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 800000) + 4000000) // 40-48 lakh
        },
        trades: {
          labels: months,
          wins: months.map(() => Math.floor(Math.random() * 20) + 10),
          losses: months.map(() => Math.floor(Math.random() * 15) + 5)
        },
        returns: {
          labels: months,
          data: months.map(() => (Math.random() * 10 - 2).toFixed(2))
        }
      };
    } else if (user.userType === 'investor') {
      chartData = {
        portfolio: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 800000) + 4000000) // 40-48 lakh
        },
        allocation: {
          labels: ['Stocks', 'Bonds', 'Real Estate', 'Gold', 'Cash'],
          data: [50, 25, 15, 5, 5] // Percentage allocation
        },
        returns: {
          labels: months,
          data: months.map(() => (Math.random() * 12 - 3).toFixed(2))
        }
      };
    } else if (user.userType === 'advisor') {
      chartData = {
        aum: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 8000000) + 40000000) // 4-8 crore AUM
        },
        clients: {
          labels: months,
          data: months.map(() => Math.floor(Math.random() * 10) + 50) // 50-60 clients
        },
        performance: {
          labels: months,
          data: months.map(() => (Math.random() * 15 + 5).toFixed(2)) // 5-20% returns
        }
      };
    }
    
    res.json({ chartData, userType: user.userType });
  } catch (err) {
    console.error('Charts error:', err);
    res.status(500).json({ error: 'Failed to generate chart data' });
  }
});

app.post('/api/reports/export', authMiddleware, async (req, res) => {
  try {
    const { format } = req.body; // 'pdf' or 'csv'
    const user = req.user;
    
    // In a real app, you'd generate actual files here
    // For now, we'll return a success message
    
    if (format === 'pdf') {
      res.json({ 
        success: true, 
        message: 'PDF report generated successfully',
        downloadUrl: `/downloads/report_${user.id}_${Date.now()}.pdf`
      });
    } else if (format === 'csv') {
      res.json({ 
        success: true, 
        message: 'CSV data exported successfully',
        downloadUrl: `/downloads/data_${user.id}_${Date.now()}.csv`
      });
    } else {
      res.status(400).json({ error: 'Invalid format' });
    }
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Failed to export report' });
  }
});

// Expense Tracking API endpoints
app.post('/api/expenses', authMiddleware, async (req, res) => {
  try {
    const { category, amount, description, date } = req.body;
    
    if (!category || !amount || !date) {
      return res.status(400).json({ error: 'Category, amount, and date are required' });
    }
    
    const result = await db.run(
      'INSERT INTO expenses (userId, category, amount, description, date) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, category, parseFloat(amount), description || '', date]
    );
    
    res.json({
      success: true,
      expense: {
        id: result.lastID || result.lastInsertRowid,
        category,
        amount: parseFloat(amount),
        description,
        date
      }
    });
  } catch (err) {
    console.error('Add expense error:', err);
    res.status(500).json({ error: 'Failed to add expense' });
  }
});

app.get('/api/expenses', authMiddleware, async (req, res) => {
  try {
    const { month, year, category } = req.query;
    
    let sql = 'SELECT * FROM expenses WHERE userId = ?';
    let params = [req.user.id];
    
    if (month && year) {
      sql += ' AND strftime("%m", date) = ? AND strftime("%Y", date) = ?';
      params.push(month.padStart(2, '0'), year);
    }
    
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    
    sql += ' ORDER BY date DESC';
    
    const expenses = await db.all(sql, params);
    
    // Calculate totals by category
    const categoryTotals = {};
    let totalAmount = 0;
    
    expenses.forEach(expense => {
      if (!categoryTotals[expense.category]) {
        categoryTotals[expense.category] = 0;
      }
      categoryTotals[expense.category] += expense.amount;
      totalAmount += expense.amount;
    });
    
    res.json({
      success: true,
      expenses,
      categoryTotals,
      totalAmount,
      count: expenses.length
    });
  } catch (err) {
    console.error('Get expenses error:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

app.delete('/api/expenses/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Verify expense belongs to user
    const expense = await db.get('SELECT * FROM expenses WHERE id = ? AND userId = ?', [id, req.user.id]);
    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    
    await db.run('DELETE FROM expenses WHERE id = ? AND userId = ?', [id, req.user.id]);
    
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (err) {
    console.error('Delete expense error:', err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

// Income Tracking API endpoints
app.post('/api/income', authMiddleware, async (req, res) => {
  try {
    const { source, amount, description, date } = req.body;
    
    if (!source || !amount || !date) {
      return res.status(400).json({ error: 'Source, amount, and date are required' });
    }
    
    const result = await db.run(
      'INSERT INTO income (userId, source, amount, description, date) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, source, parseFloat(amount), description || '', date]
    );
    
    res.json({
      success: true,
      income: {
        id: result.lastID || result.lastInsertRowid,
        source,
        amount: parseFloat(amount),
        description,
        date
      }
    });
  } catch (err) {
    console.error('Add income error:', err);
    res.status(500).json({ error: 'Failed to add income' });
  }
});

app.get('/api/income', authMiddleware, async (req, res) => {
  try {
    const { month, year } = req.query;
    
    let sql = 'SELECT * FROM income WHERE userId = ?';
    let params = [req.user.id];
    
    if (month && year) {
      sql += ' AND strftime("%m", date) = ? AND strftime("%Y", date) = ?';
      params.push(month.padStart(2, '0'), year);
    }
    
    sql += ' ORDER BY date DESC';
    
    const income = await db.all(sql, params);
    
    const totalAmount = income.reduce((sum, item) => sum + item.amount, 0);
    
    res.json({
      success: true,
      income,
      totalAmount,
      count: income.length
    });
  } catch (err) {
    console.error('Get income error:', err);
    res.status(500).json({ error: 'Failed to fetch income' });
  }
});

// Trader Type Update API
app.post('/api/trader/update-type', authMiddleware, async (req, res) => {
  try {
    const { traderType, tradingCategory } = req.body;
    const userId = req.user.id;
    
    if (!traderType || !tradingCategory) {
      return res.status(400).json({ error: 'Trader type and trading category are required' });
    }
    
    // Update user's trader preferences (you can extend the users table or create a separate table)
    // For now, we'll just acknowledge the update
    console.log(`User ${userId} updated trader type: ${traderType}, category: ${tradingCategory}`);
    
    // Store trader preferences in database
    await db.run(`
      INSERT OR REPLACE INTO trader_preferences (userId, traderType, tradingCategory, updatedAt)
      VALUES (?, ?, ?, ?)
    `, [userId, traderType, tradingCategory, new Date().toISOString()]);
    
    res.json({ 
      success: true, 
      message: 'Trader type updated successfully',
      traderType,
      tradingCategory
    });
  } catch (err) {
    console.error('Trader type update error:', err);
    res.status(500).json({ error: 'Failed to update trader type' });
  }
});

// Get Trader Preferences
app.get('/api/trader/preferences', authMiddleware, async (req, res) => {
  try {
    const preferences = await db.get(
      'SELECT traderType, tradingCategory FROM trader_preferences WHERE userId = ?',
      [req.user.id]
    );
    
    res.json(preferences || { traderType: null, tradingCategory: null });
  } catch (error) {
    console.error('Get trader preferences error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Trades Management API
app.post('/api/trades', authMiddleware, async (req, res) => {
  try {
    const { symbol, type, quantity, orderType, limitPrice, stopLoss, takeProfit, notes } = req.body;
    
    if (!symbol || !type || !quantity) {
      return res.status(400).json({ error: 'Symbol, type, and quantity are required' });
    }
    
    const result = await db.run(`
      INSERT INTO trades (userId, symbol, type, quantity, orderType, limitPrice, stopLoss, takeProfit, notes, status, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `, [req.user.id, symbol, type, quantity, orderType, limitPrice, stopLoss, takeProfit, notes, new Date().toISOString()]);
    
    res.json({ 
      success: true, 
      tradeId: result.lastID,
      message: 'Trade added successfully' 
    });
  } catch (error) {
    console.error('Add trade error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/trades', authMiddleware, async (req, res) => {
  try {
    const trades = await db.all(
      'SELECT * FROM trades WHERE userId = ? ORDER BY createdAt DESC LIMIT 50',
      [req.user.id]
    );
    
    res.json(trades);
  } catch (error) {
    console.error('Get trades error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/trades/:id', authMiddleware, async (req, res) => {
  try {
    await db.run('DELETE FROM trades WHERE id = ? AND userId = ?', [req.params.id, req.user.id]);
    res.json({ success: true, message: 'Trade deleted successfully' });
  } catch (error) {
    console.error('Delete trade error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Watchlist Management API
app.post('/api/watchlist', authMiddleware, async (req, res) => {
  try {
    const { symbol, alertPrice } = req.body;
    
    if (!symbol) {
      return res.status(400).json({ error: 'Symbol is required' });
    }
    
    // Check if symbol already exists
    const existing = await db.get(
      'SELECT id FROM watchlist WHERE userId = ? AND symbol = ?',
      [req.user.id, symbol]
    );
    
    if (existing) {
      return res.status(400).json({ error: 'Symbol already in watchlist' });
    }
    
    const result = await db.run(`
      INSERT INTO watchlist (userId, symbol, alertPrice, createdAt)
      VALUES (?, ?, ?, ?)
    `, [req.user.id, symbol, alertPrice, new Date().toISOString()]);
    
    res.json({ 
      success: true, 
      watchlistId: result.lastID,
      message: 'Symbol added to watchlist' 
    });
  } catch (error) {
    console.error('Add to watchlist error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/watchlist', authMiddleware, async (req, res) => {
  try {
    const watchlist = await db.all(
      'SELECT * FROM watchlist WHERE userId = ? ORDER BY createdAt DESC',
      [req.user.id]
    );
    
    // Add simulated current prices
    const watchlistWithPrices = watchlist.map(item => ({
      ...item,
      currentPrice: (Math.random() * 1000 + 100).toFixed(2),
      change: (Math.random() * 10 - 5).toFixed(2),
      changePercent: (Math.random() * 10 - 5).toFixed(2)
    }));
    
    res.json(watchlistWithPrices);
  } catch (error) {
    console.error('Get watchlist error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/watchlist/:id', authMiddleware, async (req, res) => {
  try {
    await db.run('DELETE FROM watchlist WHERE id = ? AND userId = ?', [req.params.id, req.user.id]);
    res.json({ success: true, message: 'Symbol removed from watchlist' });
  } catch (error) {
    console.error('Remove from watchlist error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Portfolio Data API
app.get('/api/portfolio', authMiddleware, async (req, res) => {
  try {
    // Get user's trades
    const trades = await db.all(
      'SELECT * FROM trades WHERE userId = ? AND status = "open"',
      [req.user.id]
    );
    
    // Get user's expenses and income for the current month
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();
    
    const expenses = await db.all(
      'SELECT SUM(amount) as total FROM expenses WHERE userId = ? AND strftime("%m", date) = ? AND strftime("%Y", date) = ?',
      [req.user.id, currentMonth.toString().padStart(2, '0'), currentYear.toString()]
    );
    
    const income = await db.all(
      'SELECT SUM(amount) as total FROM income WHERE userId = ? AND strftime("%m", date) = ? AND strftime("%Y", date) = ?',
      [req.user.id, currentMonth.toString().padStart(2, '0'), currentYear.toString()]
    );
    
    const totalExpenses = expenses[0]?.total || 0;
    const totalIncome = income[0]?.total || 0;
    const netSavings = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? ((netSavings / totalIncome) * 100).toFixed(1) : 0;
    
    // Calculate portfolio value (simulated)
    const portfolioValue = trades.reduce((sum, trade) => {
      const currentPrice = Math.random() * 1000 + 100;
      return sum + (trade.quantity * currentPrice);
    }, 0);
    
    const unrealizedPnL = trades.reduce((sum, trade) => {
      const entryPrice = trade.limitPrice || Math.random() * 1000 + 100;
      const currentPrice = Math.random() * 1000 + 100;
      const pnl = (currentPrice - entryPrice) * trade.quantity;
      return sum + pnl;
    }, 0);
    
    res.json({
      accountBalance: totalIncome,
      portfolioValue: portfolioValue,
      unrealizedPnL: unrealizedPnL,
      monthlyIncome: totalIncome,
      monthlyExpenses: totalExpenses,
      netSavings: netSavings,
      savingsRate: savingsRate,
      totalTrades: trades.length,
      openPositions: trades.length
    });
  } catch (error) {
    console.error('Get portfolio error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Trading Notes API
app.post('/api/trading-notes', authMiddleware, async (req, res) => {
  try {
    const { symbol, type, notes, pnl, strategy } = req.body;
    
    if (!notes) {
      return res.status(400).json({ error: 'Notes are required' });
    }
    
    const result = await db.run(`
      INSERT INTO trading_notes (userId, symbol, type, notes, pnl, strategy, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [req.user.id, symbol, type, notes, pnl, strategy, new Date().toISOString()]);
    
    res.json({ 
      success: true, 
      noteId: result.lastID,
      message: 'Trading note saved successfully' 
    });
  } catch (error) {
    console.error('Add trading note error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/trading-notes', authMiddleware, async (req, res) => {
  try {
    const notes = await db.all(
      'SELECT * FROM trading_notes WHERE userId = ? ORDER BY createdAt DESC LIMIT 20',
      [req.user.id]
    );
    
    res.json(notes);
  } catch (error) {
    console.error('Get trading notes error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Specialized Tax AI Advisor API
// Specialized Tax AI Advisor API
app.post('/api/tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Tax Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate tax advice' });
  }
});

// Business AI Advisor API
app.post('/api/business-advice', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Business Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Business advice error:', err);
    res.status(500).json({ error: 'Failed to generate business advice' });
  }
});

// Business Tax AI API
app.post('/api/business-tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Tax Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Business tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate business tax advice' });
  }
});

// Trading Tax AI API
app.post('/api/trading-tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Trading Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Trading tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate trading tax advice' });
  }
});

// Forex Tax AI API
app.post('/api/forex-tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Trading Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Forex tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate forex tax advice' });
  }
});

// Startup Tax AI APIs
app.post('/api/startup-tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Business Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Startup tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate startup tax advice' });
  }
});

app.post('/api/startup-forex-tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Business Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Startup forex tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate startup forex tax advice' });
  }
});

app.post('/api/startup-stock-tax-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Business Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Startup stock tax AI error:', err);
    res.status(500).json({ error: 'Failed to generate startup stock tax advice' });
  }
});

// Trading Strategy AI API
app.post('/api/trading-strategy-ai', authMiddleware, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question required' });

    const marketData = await getRealTimeMarketData();
    const advice = await getOpenAIResponse(question, req.user.userType, 'Trading Advisor', marketData);
    
    res.json({ success: true, advice });
  } catch (err) {
    console.error('Trading strategy AI error:', err);
    res.status(500).json({ error: 'Failed to generate trading strategy advice' });
  }
});

// Generate comprehensive user financial profile
async function generateUserFinancialProfile(income, expenses, userId) {
  const totalIncome = income.reduce((sum, item) => sum + item.amount, 0);
  const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);
  
  // Categorize income sources
  const incomeSources = {};
  income.forEach(item => {
    incomeSources[item.source] = (incomeSources[item.source] || 0) + item.amount;
  });
  
  // Categorize expenses and identify deductions
  const expenseCategories = {};
  const taxDeductions = {};
  
  expenses.forEach(expense => {
    expenseCategories[expense.category] = (expenseCategories[expense.category] || 0) + expense.amount;
    
    // Identify tax-deductible expenses
    switch (expense.category) {
      case 'Healthcare':
        taxDeductions['Section 80D (Medical)'] = (taxDeductions['Section 80D (Medical)'] || 0) + expense.amount;
        break;
      case 'Education':
        taxDeductions['Section 80C (Education)'] = (taxDeductions['Section 80C (Education)'] || 0) + expense.amount;
        break;
    }
  });
  
  // Calculate current tax situation
  const currentDeductions = Object.values(taxDeductions).reduce((sum, amt) => sum + amt, 0);
  const taxableIncome = Math.max(0, totalIncome - currentDeductions);
  const taxCalculation = calculateIncomeTaxDetailed(taxableIncome);
  
  // Calculate potential optimizations
  const maxPossibleDeductions = 150000 + 75000; // 80C + 80D limits
  const additionalDeductionsNeeded = Math.max(0, maxPossibleDeductions - currentDeductions);
  const optimizedTaxableIncome = Math.max(0, totalIncome - maxPossibleDeductions);
  const optimizedTaxCalculation = calculateIncomeTaxDetailed(optimizedTaxableIncome);
  const potentialSavings = taxCalculation.totalTax - optimizedTaxCalculation.totalTax;
  
  return {
    totalIncome,
    totalExpenses,
    netIncome: totalIncome - totalExpenses,
    incomeSources,
    expenseCategories,
    taxDeductions,
    currentDeductions,
    taxableIncome,
    taxCalculation,
    optimization: {
      maxPossibleDeductions,
      additionalDeductionsNeeded,
      optimizedTaxableIncome,
      optimizedTaxCalculation,
      potentialSavings
    },
    savingsRate: totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome * 100).toFixed(1) : 0,
    monthlyIncome: totalIncome / 12,
    monthlyExpenses: totalExpenses / 12
  };
}

// Generate personalized tax advice based on user's actual data
async function generatePersonalizedTaxAdvice(question, profile) {
  const q = question.toLowerCase();
  let advice = '';
  
  // Analyze question type and provide specific advice
  if (q.includes('save tax') || q.includes('tax saving') || q.includes('reduce tax')) {
    advice = generateTaxSavingAdvice(profile);
  } else if (q.includes('deduction') || q.includes('80c') || q.includes('80d')) {
    advice = generateDeductionAdvice(profile);
  } else if (q.includes('regime') || q.includes('old') || q.includes('new')) {
    advice = generateRegimeAdvice(profile);
  } else if (q.includes('invest') || q.includes('investment')) {
    advice = generateInvestmentAdvice(profile);
  } else if (q.includes('salary') || q.includes('income')) {
    advice = generateIncomeAdvice(profile);
  } else if (q.includes('hra') || q.includes('house rent')) {
    advice = generateHRAAdvice(profile);
  } else if (q.includes('medical') || q.includes('health')) {
    advice = generateMedicalAdvice(profile);
  } else if (q.includes('calculate') || q.includes('tax liability')) {
    advice = generateTaxCalculationAdvice(profile);
  } else {
    advice = generateGeneralTaxAdvice(profile, question);
  }
  
  return advice;
}

function generateTaxSavingAdvice(profile) {
  let advice = `🎯 **PERSONALIZED TAX SAVING STRATEGY**\n\n`;
  advice += `Based on your current income of ₹${profile.totalIncome.toLocaleString('en-IN')}, here's your specific tax-saving roadmap:\n\n`;
  
  advice += `📊 **YOUR CURRENT TAX SITUATION:**\n`;
  advice += `• Current Tax Liability: ₹${profile.taxCalculation.totalTax.toLocaleString('en-IN')}\n`;
  advice += `• Effective Tax Rate: ${profile.taxCalculation.effectiveRate}%\n`;
  advice += `• Current Deductions: ₹${profile.currentDeductions.toLocaleString('en-IN')}\n\n`;
  
  if (profile.optimization.potentialSavings > 0) {
    advice += `💰 **IMMEDIATE SAVINGS OPPORTUNITY:**\n`;
    advice += `You can save ₹${profile.optimization.potentialSavings.toLocaleString('en-IN')} in taxes by maximizing deductions!\n\n`;
    
    advice += `🎯 **SPECIFIC ACTIONS FOR YOU:**\n`;
    
    if (profile.optimization.additionalDeductionsNeeded > 0) {
      const needed80C = Math.max(0, 150000 - (profile.taxDeductions['Section 80C (Education)'] || 0));
      const needed80D = Math.max(0, 75000 - (profile.taxDeductions['Section 80D (Medical)'] || 0));
      
      if (needed80C > 0) {
        advice += `• Invest ₹${needed80C.toLocaleString('en-IN')} more in Section 80C instruments:\n`;
        advice += `  - PPF: ₹${Math.min(needed80C, 150000).toLocaleString('en-IN')} (15-year lock-in, tax-free returns)\n`;
        advice += `  - ELSS Mutual Funds: ₹${Math.min(needed80C, 150000).toLocaleString('en-IN')} (3-year lock-in, market returns)\n`;
        advice += `  - Life Insurance: Consider term insurance premium\n\n`;
      }
      
      if (needed80D > 0) {
        advice += `• Increase health insurance coverage by ₹${needed80D.toLocaleString('en-IN')}:\n`;
        advice += `  - Family health insurance: Up to ₹25,000 deduction\n`;
        advice += `  - Parents' health insurance: Additional ₹25,000 (₹50,000 if senior citizens)\n\n`;
      }
    }
  } else {
    advice += `✅ **EXCELLENT!** You're already optimizing your tax deductions well.\n\n`;
  }
  
  // Monthly investment suggestion
  const monthlyInvestmentNeeded = profile.optimization.additionalDeductionsNeeded / 12;
  if (monthlyInvestmentNeeded > 0) {
    advice += `📅 **MONTHLY INVESTMENT PLAN:**\n`;
    advice += `Invest ₹${Math.round(monthlyInvestmentNeeded).toLocaleString('en-IN')} per month to maximize tax savings.\n`;
    advice += `Suggested allocation:\n`;
    advice += `• PPF: ₹${Math.round(monthlyInvestmentNeeded * 0.6).toLocaleString('en-IN')}/month\n`;
    advice += `• ELSS: ₹${Math.round(monthlyInvestmentNeeded * 0.4).toLocaleString('en-IN')}/month\n\n`;
  }
  
  return advice;
}

function generateDeductionAdvice(profile) {
  let advice = `📋 **YOUR DEDUCTION ANALYSIS**\n\n`;
  
  advice += `💰 **CURRENT DEDUCTIONS (₹${profile.currentDeductions.toLocaleString('en-IN')}):**\n`;
  Object.entries(profile.taxDeductions).forEach(([section, amount]) => {
    advice += `• ${section}: ₹${amount.toLocaleString('en-IN')}\n`;
  });
  
  advice += `\n🎯 **AVAILABLE DEDUCTION LIMITS:**\n`;
  advice += `• Section 80C: ₹1,50,000 (You've used: ₹${(profile.taxDeductions['Section 80C (Education)'] || 0).toLocaleString('en-IN')})\n`;
  advice += `• Section 80D: ₹75,000 (You've used: ₹${(profile.taxDeductions['Section 80D (Medical)'] || 0).toLocaleString('en-IN')})\n\n`;
  
  const remaining80C = 150000 - (profile.taxDeductions['Section 80C (Education)'] || 0);
  const remaining80D = 75000 - (profile.taxDeductions['Section 80D (Medical)'] || 0);
  
  if (remaining80C > 0 || remaining80D > 0) {
    advice += `🚀 **UNUSED DEDUCTION OPPORTUNITIES:**\n`;
    if (remaining80C > 0) {
      advice += `• Section 80C: ₹${remaining80C.toLocaleString('en-IN')} remaining\n`;
      advice += `  Options: PPF, ELSS, Life Insurance, Home Loan Principal\n`;
    }
    if (remaining80D > 0) {
      advice += `• Section 80D: ₹${remaining80D.toLocaleString('en-IN')} remaining\n`;
      advice += `  Options: Health Insurance Premium, Preventive Health Check-up\n`;
    }
    
    const totalPotentialSaving = (remaining80C + remaining80D) * 0.2; // Assuming 20% tax bracket
    advice += `\n💡 **POTENTIAL TAX SAVING:** ₹${Math.round(totalPotentialSaving).toLocaleString('en-IN')}\n`;
  }
  
  return advice;
}

function generateRegimeAdvice(profile) {
  // Calculate tax under both regimes
  const newRegimeTax = profile.taxCalculation.totalTax;
  
  // Old regime calculation (simplified)
  let oldRegimeTaxableIncome = profile.totalIncome;
  oldRegimeTaxableIncome -= Math.min(150000, profile.currentDeductions); // Standard deduction + 80C
  oldRegimeTaxableIncome -= 50000; // Standard deduction
  
  const oldRegimeTax = calculateOldRegimeTax(oldRegimeTaxableIncome);
  
  let advice = `⚖️ **TAX REGIME COMPARISON FOR YOUR INCOME**\n\n`;
  advice += `Based on your income of ₹${profile.totalIncome.toLocaleString('en-IN')}:\n\n`;
  
  advice += `🆕 **NEW TAX REGIME:**\n`;
  advice += `• Tax Liability: ₹${newRegimeTax.toLocaleString('en-IN')}\n`;
  advice += `• No deductions allowed\n`;
  advice += `• Lower tax rates\n\n`;
  
  advice += `🏛️ **OLD TAX REGIME:**\n`;
  advice += `• Tax Liability: ₹${oldRegimeTax.toLocaleString('en-IN')}\n`;
  advice += `• With current deductions: ₹${profile.currentDeductions.toLocaleString('en-IN')}\n`;
  advice += `• Higher tax rates but deductions available\n\n`;
  
  const difference = Math.abs(newRegimeTax - oldRegimeTax);
  if (newRegimeTax < oldRegimeTax) {
    advice += `✅ **RECOMMENDATION: NEW TAX REGIME**\n`;
    advice += `You save ₹${difference.toLocaleString('en-IN')} with the new regime.\n`;
  } else {
    advice += `✅ **RECOMMENDATION: OLD TAX REGIME**\n`;
    advice += `You save ₹${difference.toLocaleString('en-IN')} with the old regime.\n`;
    advice += `Continue maximizing your deductions under Section 80C and 80D.\n`;
  }
  
  return advice;
}

function generateInvestmentAdvice(profile) {
  let advice = `📈 **PERSONALIZED INVESTMENT STRATEGY**\n\n`;
  
  const monthlyIncome = profile.monthlyIncome;
  const monthlyExpenses = profile.monthlyExpenses;
  const monthlySavings = monthlyIncome - monthlyExpenses;
  
  advice += `💰 **YOUR FINANCIAL CAPACITY:**\n`;
  advice += `• Monthly Income: ₹${Math.round(monthlyIncome).toLocaleString('en-IN')}\n`;
  advice += `• Monthly Expenses: ₹${Math.round(monthlyExpenses).toLocaleString('en-IN')}\n`;
  advice += `• Monthly Savings: ₹${Math.round(monthlySavings).toLocaleString('en-IN')}\n`;
  advice += `• Savings Rate: ${profile.savingsRate}%\n\n`;
  
  if (monthlySavings > 0) {
    advice += `🎯 **RECOMMENDED INVESTMENT ALLOCATION:**\n\n`;
    
    // Emergency fund
    const emergencyFund = monthlyExpenses * 6;
    advice += `1️⃣ **EMERGENCY FUND (Priority 1):**\n`;
    advice += `   Target: ₹${Math.round(emergencyFund).toLocaleString('en-IN')} (6 months expenses)\n`;
    advice += `   Invest in: Liquid funds or high-yield savings account\n\n`;
    
    // Tax-saving investments
    const monthlyTaxSaving = Math.min(12500, monthlySavings * 0.3); // ₹1.5L annually
    advice += `2️⃣ **TAX-SAVING INVESTMENTS (Section 80C):**\n`;
    advice += `   Monthly: ₹${Math.round(monthlyTaxSaving).toLocaleString('en-IN')}\n`;
    advice += `   • PPF: ₹${Math.round(monthlyTaxSaving * 0.6).toLocaleString('en-IN')} (safe, tax-free)\n`;
    advice += `   • ELSS: ₹${Math.round(monthlyTaxSaving * 0.4).toLocaleString('en-IN')} (market-linked)\n\n`;
    
    // Long-term wealth creation
    const remainingSavings = monthlySavings - monthlyTaxSaving;
    if (remainingSavings > 0) {
      advice += `3️⃣ **WEALTH CREATION:**\n`;
      advice += `   Monthly: ₹${Math.round(remainingSavings).toLocaleString('en-IN')}\n`;
      advice += `   • Large Cap Funds: ₹${Math.round(remainingSavings * 0.4).toLocaleString('en-IN')}\n`;
      advice += `   • Mid Cap Funds: ₹${Math.round(remainingSavings * 0.3).toLocaleString('en-IN')}\n`;
      advice += `   • International Funds: ₹${Math.round(remainingSavings * 0.3).toLocaleString('en-IN')}\n\n`;
    }
    
    // Annual projection
    const annualInvestment = monthlySavings * 12;
    const projectedValue = annualInvestment * Math.pow(1.12, 10); // 12% return for 10 years
    advice += `📊 **10-YEAR PROJECTION:**\n`;
    advice += `Annual Investment: ₹${Math.round(annualInvestment).toLocaleString('en-IN')}\n`;
    advice += `Projected Value: ₹${Math.round(projectedValue).toLocaleString('en-IN')}\n`;
  } else {
    advice += `⚠️ **EXPENSE OPTIMIZATION NEEDED:**\n`;
    advice += `Your expenses exceed income. Focus on:\n`;
    advice += `• Reducing unnecessary expenses\n`;
    advice += `• Increasing income sources\n`;
    advice += `• Creating a budget plan\n`;
  }
  
  return advice;
}

function generateTaxCalculationAdvice(profile) {
  let advice = `🧮 **YOUR DETAILED TAX CALCULATION**\n\n`;
  
  advice += `💰 **INCOME BREAKDOWN:**\n`;
  Object.entries(profile.incomeSources).forEach(([source, amount]) => {
    advice += `• ${source}: ₹${amount.toLocaleString('en-IN')}\n`;
  });
  advice += `**Total Income: ₹${profile.totalIncome.toLocaleString('en-IN')}**\n\n`;
  
  advice += `📊 **TAX CALCULATION (NEW REGIME):**\n`;
  profile.taxCalculation.taxBreakdown.forEach(slab => {
    advice += `• ${slab.slab}: ${slab.rate} = ₹${slab.amount.toLocaleString('en-IN')}\n`;
  });
  
  advice += `\n💸 **FINAL TAX LIABILITY:**\n`;
  advice += `• Gross Tax: ₹${profile.taxCalculation.grossTax.toLocaleString('en-IN')}\n`;
  advice += `• Health & Education Cess (4%): ₹${profile.taxCalculation.cess.toLocaleString('en-IN')}\n`;
  advice += `• **Total Tax: ₹${profile.taxCalculation.totalTax.toLocaleString('en-IN')}**\n`;
  advice += `• **Effective Rate: ${profile.taxCalculation.effectiveRate}%**\n`;
  advice += `• **Net Income: ₹${profile.taxCalculation.netIncome.toLocaleString('en-IN')}**\n\n`;
  
  // Monthly breakdown
  const monthlyTax = profile.taxCalculation.totalTax / 12;
  const monthlyNetIncome = profile.taxCalculation.netIncome / 12;
  
  advice += `📅 **MONTHLY BREAKDOWN:**\n`;
  advice += `• Monthly Tax: ₹${Math.round(monthlyTax).toLocaleString('en-IN')}\n`;
  advice += `• Monthly Net Income: ₹${Math.round(monthlyNetIncome).toLocaleString('en-IN')}\n`;
  
  return advice;
}

function generateGeneralTaxAdvice(profile, question) {
  let advice = `🤖 **PERSONALIZED TAX GUIDANCE**\n\n`;
  advice += `Based on your question: "${question}"\n\n`;
  advice += `📊 **YOUR FINANCIAL SNAPSHOT:**\n`;
  advice += `• Annual Income: ₹${profile.totalIncome.toLocaleString('en-IN')}\n`;
  advice += `• Current Tax: ₹${profile.taxCalculation.totalTax.toLocaleString('en-IN')}\n`;
  advice += `• Savings Rate: ${profile.savingsRate}%\n\n`;
  
  advice += `💡 **KEY RECOMMENDATIONS:**\n`;
  advice += `• Maximize Section 80C deductions (₹1.5L limit)\n`;
  advice += `• Get health insurance for 80D benefits\n`;
  advice += `• Plan investments for long-term wealth creation\n`;
  advice += `• Consider SIP for rupee-cost averaging\n\n`;
  
  if (profile.optimization.potentialSavings > 0) {
    advice += `🎯 **IMMEDIATE ACTION:**\n`;
    advice += `You can save ₹${profile.optimization.potentialSavings.toLocaleString('en-IN')} in taxes this year!\n`;
  }
  
  return advice;
}

function calculateOldRegimeTax(taxableIncome) {
  let tax = 0;
  
  if (taxableIncome > 250000) tax += Math.min(taxableIncome - 250000, 250000) * 0.05;
  if (taxableIncome > 500000) tax += Math.min(taxableIncome - 500000, 500000) * 0.20;
  if (taxableIncome > 1000000) tax += (taxableIncome - 1000000) * 0.30;
  
  const cess = tax * 0.04;
  return Math.round(tax + cess);
}

// Tax Report Generation API
app.get('/api/tax-report', authMiddleware, async (req, res) => {
  try {
    const { year = new Date().getFullYear() } = req.query;
    const userId = req.user.id;
    
    // Get all income for the year
    const income = await db.all(
      'SELECT * FROM income WHERE userId = ? AND strftime("%Y", date) = ? ORDER BY date',
      [userId, year.toString()]
    );
    
    // Get all expenses for the year
    const expenses = await db.all(
      'SELECT * FROM expenses WHERE userId = ? AND strftime("%Y", date) = ? ORDER BY date',
      [userId, year.toString()]
    );
    
    // Calculate totals
    const totalIncome = income.reduce((sum, item) => sum + item.amount, 0);
    const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);
    
    // Categorize expenses for tax deductions
    const taxDeductibleExpenses = {};
    const businessExpenses = {};
    
    expenses.forEach(expense => {
      switch (expense.category) {
        case 'Healthcare':
          taxDeductibleExpenses['Medical Expenses'] = (taxDeductibleExpenses['Medical Expenses'] || 0) + expense.amount;
          break;
        case 'Education':
          taxDeductibleExpenses['Education Expenses'] = (taxDeductibleExpenses['Education Expenses'] || 0) + expense.amount;
          break;
        case 'Utilities':
          if (expense.description && expense.description.toLowerCase().includes('home office')) {
            businessExpenses['Home Office'] = (businessExpenses['Home Office'] || 0) + expense.amount;
          }
          break;
        case 'Transportation':
          if (expense.description && expense.description.toLowerCase().includes('business')) {
            businessExpenses['Business Travel'] = (businessExpenses['Business Travel'] || 0) + expense.amount;
          }
          break;
      }
    });
    
    // Calculate tax using Indian tax slabs
    const taxCalculation = calculateIncomeTaxDetailed(totalIncome);
    
    // Generate deduction recommendations
    const deductionRecommendations = generateDeductionRecommendations(totalIncome, taxDeductibleExpenses);
    
    // Calculate potential savings
    const potentialSavings = calculatePotentialTaxSavings(totalIncome, taxDeductibleExpenses);
    
    const taxReport = {
      year: parseInt(year),
      financialSummary: {
        totalIncome,
        totalExpenses,
        netIncome: totalIncome - totalExpenses,
        taxableIncome: Math.max(0, totalIncome - Object.values(taxDeductibleExpenses).reduce((sum, amt) => sum + amt, 0))
      },
      taxCalculation,
      deductions: {
        claimed: taxDeductibleExpenses,
        potential: deductionRecommendations,
        potentialSavings
      },
      businessExpenses,
      recommendations: generateTaxRecommendations(totalIncome, taxCalculation, taxDeductibleExpenses),
      generatedAt: new Date().toISOString()
    };
    
    res.json({ success: true, taxReport });
  } catch (err) {
    console.error('Tax report generation error:', err);
    res.status(500).json({ error: 'Failed to generate tax report' });
  }
});

// Helper function for detailed tax calculation
function calculateIncomeTaxDetailed(income) {
  let tax = 0;
  let taxBreakdown = [];
  
  // New Tax Regime (2023-24)
  if (income <= 300000) {
    taxBreakdown.push({ slab: 'Up to ₹3,00,000', rate: '0%', amount: 0 });
  } else {
    taxBreakdown.push({ slab: 'Up to ₹3,00,000', rate: '0%', amount: 0 });
    
    if (income > 300000) {
      const taxableAt5 = Math.min(income - 300000, 300000);
      const taxAt5 = taxableAt5 * 0.05;
      tax += taxAt5;
      taxBreakdown.push({ slab: '₹3,00,001 - ₹6,00,000', rate: '5%', amount: taxAt5 });
    }
    
    if (income > 600000) {
      const taxableAt10 = Math.min(income - 600000, 300000);
      const taxAt10 = taxableAt10 * 0.10;
      tax += taxAt10;
      taxBreakdown.push({ slab: '₹6,00,001 - ₹9,00,000', rate: '10%', amount: taxAt10 });
    }
    
    if (income > 900000) {
      const taxableAt15 = Math.min(income - 900000, 300000);
      const taxAt15 = taxableAt15 * 0.15;
      tax += taxAt15;
      taxBreakdown.push({ slab: '₹9,00,001 - ₹12,00,000', rate: '15%', amount: taxAt15 });
    }
    
    if (income > 1200000) {
      const taxableAt20 = Math.min(income - 1200000, 300000);
      const taxAt20 = taxableAt20 * 0.20;
      tax += taxAt20;
      taxBreakdown.push({ slab: '₹12,00,001 - ₹15,00,000', rate: '20%', amount: taxAt20 });
    }
    
    if (income > 1500000) {
      const taxableAt30 = income - 1500000;
      const taxAt30 = taxableAt30 * 0.30;
      tax += taxAt30;
      taxBreakdown.push({ slab: 'Above ₹15,00,000', rate: '30%', amount: taxAt30 });
    }
  }
  
  // Add cess
  const cess = tax * 0.04;
  const totalTax = tax + cess;
  
  return {
    grossTax: Math.round(tax),
    cess: Math.round(cess),
    totalTax: Math.round(totalTax),
    netIncome: Math.round(income - totalTax),
    effectiveRate: income > 0 ? ((totalTax / income) * 100).toFixed(2) : 0,
    taxBreakdown
  };
}

// Generate deduction recommendations
function generateDeductionRecommendations(income, currentDeductions) {
  const recommendations = {};
  
  // 80C Deductions (up to ₹1.5 lakh)
  const current80C = (currentDeductions['Education Expenses'] || 0);
  if (current80C < 150000) {
    recommendations['Section 80C'] = {
      limit: 150000,
      current: current80C,
      potential: 150000 - current80C,
      options: ['PPF', 'ELSS Mutual Funds', 'Life Insurance Premium', 'Home Loan Principal', 'NSC']
    };
  }
  
  // 80D Medical Insurance (up to ₹25,000 for self, ₹50,000 for parents)
  const currentMedical = (currentDeductions['Medical Expenses'] || 0);
  if (currentMedical < 75000) {
    recommendations['Section 80D'] = {
      limit: 75000,
      current: currentMedical,
      potential: 75000 - currentMedical,
      options: ['Health Insurance Premium', 'Preventive Health Check-up']
    };
  }
  
  // HRA Deduction (if applicable)
  if (income > 300000) {
    recommendations['HRA Exemption'] = {
      limit: 'Variable',
      current: 0,
      potential: 'Up to 50% of salary',
      options: ['House Rent Allowance', 'Rent Receipts Required']
    };
  }
  
  return recommendations;
}

// Calculate potential tax savings
function calculatePotentialTaxSavings(income, currentDeductions) {
  const currentTax = calculateIncomeTaxDetailed(income).totalTax;
  
  // Assume maximum deductions
  const maxDeductions = 150000 + 75000; // 80C + 80D
  const currentDeductionTotal = Object.values(currentDeductions).reduce((sum, amt) => sum + amt, 0);
  const additionalDeductions = Math.max(0, maxDeductions - currentDeductionTotal);
  
  const taxableIncomeWithDeductions = Math.max(0, income - currentDeductionTotal - additionalDeductions);
  const taxWithDeductions = calculateIncomeTaxDetailed(taxableIncomeWithDeductions).totalTax;
  
  return {
    currentTax,
    taxWithMaxDeductions: taxWithDeductions,
    potentialSavings: currentTax - taxWithDeductions,
    additionalDeductionsNeeded: additionalDeductions
  };
}

// Generate tax recommendations
function generateTaxRecommendations(income, taxCalculation, deductions) {
  const recommendations = [];
  
  if (income > 250000 && Object.keys(deductions).length === 0) {
    recommendations.push({
      priority: 'High',
      category: 'Deductions',
      title: 'Start Tax-Saving Investments',
      description: 'You can save significant tax by investing in 80C instruments like PPF, ELSS, or life insurance.',
      potentialSaving: '₹46,800',
      action: 'Invest ₹1.5 lakh in tax-saving instruments'
    });
  }
  
  if (income > 500000 && !deductions['Medical Expenses']) {
    recommendations.push({
      priority: 'Medium',
      category: 'Health',
      title: 'Health Insurance Premium',
      description: 'Get health insurance to claim deduction under Section 80D.',
      potentialSaving: '₹15,600',
      action: 'Purchase health insurance for self and family'
    });
  }
  
  if (taxCalculation.effectiveRate > 20) {
    recommendations.push({
      priority: 'High',
      category: 'Planning',
      title: 'Tax Planning Strategy',
      description: 'Your effective tax rate is high. Consider comprehensive tax planning.',
      potentialSaving: 'Up to ₹50,000',
      action: 'Consult a tax advisor for advanced planning'
    });
  }
  
  if (income > 1000000) {
    recommendations.push({
      priority: 'Medium',
      category: 'Investment',
      title: 'Long-term Capital Gains Planning',
      description: 'Plan your investments for tax-efficient long-term capital gains.',
      potentialSaving: 'Variable',
      action: 'Diversify into equity mutual funds and direct stocks'
    });
  }
  
  return recommendations;
}

app.use(express.static('.'));

// AI Advice Generation Functions

async function generateBusinessAdvice(question, user) {
  const systemPrompt = `You are a business AI advisor specializing in Indian business operations, finance, and growth strategies. Provide practical, actionable advice for ${user.userType} businesses. Focus on Indian market conditions, regulations, and business practices.`;
  
  return await generateAIResponse(question, systemPrompt, 'business');
}

async function generateBusinessTaxAdvice(question, user) {
  const systemPrompt = `You are a business tax AI advisor specializing in Indian business taxation, GST, corporate tax, and compliance. Provide specific advice for ${user.userType} businesses operating in India. Include relevant sections, deadlines, and practical compliance tips.`;
  
  return await generateAIResponse(question, systemPrompt, 'business-tax');
}

async function generateTradingTaxAdvice(question, user) {
  const systemPrompt = `You are a trading tax AI advisor specializing in Indian capital gains tax, securities transaction tax (STT), and trading-related taxation. Provide specific advice for individual traders and trading businesses in India. Include relevant tax rates, exemptions, and compliance requirements.`;
  
  return await generateAIResponse(question, systemPrompt, 'trading-tax');
}

async function generateForexTaxAdvice(question, user) {
  const systemPrompt = `You are a forex tax AI advisor specializing in Indian forex trading taxation, FEMA regulations, and currency trading compliance. Provide specific advice for forex traders operating in India. Include RBI guidelines, tax treatment, and regulatory compliance.`;
  
  return await generateAIResponse(question, systemPrompt, 'forex-tax');
}

async function generateStartupTaxAdvice(question, user) {
  const systemPrompt = `You are a startup tax AI advisor specializing in Indian startup taxation, business structure optimization, and compliance for trading startups. Provide specific advice for startup businesses in the trading and finance sector in India.`;
  
  return await generateAIResponse(question, systemPrompt, 'startup-tax');
}

async function generateStartupForexTaxAdvice(question, user) {
  const systemPrompt = `You are a startup forex tax AI advisor specializing in Indian forex trading startups, regulatory compliance, and business structure optimization for forex trading businesses in India.`;
  
  return await generateAIResponse(question, systemPrompt, 'startup-forex-tax');
}

async function generateStartupStockTaxAdvice(question, user) {
  const systemPrompt = `You are a startup stock trading tax AI advisor specializing in Indian stock trading startups, securities law compliance, and tax optimization for stock trading businesses in India.`;
  
  return await generateAIResponse(question, systemPrompt, 'startup-stock-tax');
}

async function generateTradingStrategyAdvice(question, user) {
  const systemPrompt = `You are a trading strategy AI advisor specializing in Indian stock markets, forex trading, and investment strategies. Provide practical trading advice considering Indian market conditions, regulations, and trading practices. Focus on risk management, strategy development, and market analysis.`;
  
  return await generateAIResponse(question, systemPrompt, 'trading-strategy');
}

async function generateAIResponse(question, systemPrompt, category) {
  try {
    const OPENAI_KEY = process.env.OPENAI_API_KEY;
    
    if (!OPENAI_KEY) {
      // Enhanced fallback responses based on category
      return generateFallbackResponse(question, category);
    }

    const payload = {
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question }
      ],
      max_tokens: 1000
    };

    const response = await axios.post('https://api.openai.com/v1/chat/completions', payload, {
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' }
    });

    const advice = response.data.choices && response.data.choices[0] && response.data.choices[0].message && response.data.choices[0].message.content
      ? response.data.choices[0].message.content
      : 'No response from AI';
    
    return advice;
  } catch (error) {
    console.error(`${category} AI error:`, error?.response?.data || error.message || error);
    return generateFallbackResponse(question, category);
  }
}

function generateFallbackResponse(question, category) {
  const responses = {
    'business': `🏢 **Business Advice for "${question}":**

• **Cash Flow Management**: Monitor cash flow weekly and maintain 3-6 months of operating expenses as reserve
• **Cost Optimization**: Review all expenses monthly, negotiate with vendors, and eliminate non-essential costs
• **Growth Strategy**: Focus on customer retention (cheaper than acquisition), track key metrics (CAC, LTV, churn)
• **Compliance**: Ensure GST registration if turnover > ₹20L, maintain proper books of accounts
• **Team Building**: Hire slowly, fire quickly. Focus on culture fit and skills alignment
• **Technology**: Invest in automation and digital tools to improve efficiency and reduce manual work

💡 **Key Recommendation**: Build sustainable unit economics before scaling operations.`,

    'business-tax': `📊 **Business Tax Advice for "${question}":**

• **GST Compliance**: Register for GST if annual turnover exceeds ₹20 lakhs (₹10 lakhs for special category states)
• **Corporate Tax**: Current rate is 25% for companies with turnover up to ₹400 crores, 30% above that
• **Deductions Available**: 
  - Business expenses (rent, salaries, utilities)
  - Depreciation on assets
  - Professional fees (CA, legal)
  - Marketing and advertising costs
• **Filing Requirements**: 
  - Monthly/Quarterly GST returns
  - Annual income tax return
  - TDS compliance if applicable
• **Record Keeping**: Maintain digital records, proper invoicing format, and expense documentation

⚠️ **Important**: File returns on time to avoid penalties and interest charges.`,

    'trading-tax': `📈 **Trading Tax Advice for "${question}":**

• **Capital Gains Tax**: 
  - Short-term (< 1 year): 15% on equity, normal rates on other securities
  - Long-term (> 1 year): 10% on equity gains above ₹1 lakh, 20% with indexation on debt
• **Securities Transaction Tax (STT)**: Automatically deducted on all transactions
• **Trader vs Investor**: 
  - Traders: Business income, can claim expenses, no LTCG benefit
  - Investors: Capital gains treatment, limited expense deductions
• **Record Keeping**: Maintain detailed trade logs, contract notes, and P&L statements
• **Tax Planning**: Consider tax-loss harvesting, timing of profit booking

💡 **Tip**: If you're a frequent trader, consider opting for trader status for better expense deductions.`,

    'forex-tax': `💱 **Forex Tax Advice for "${question}":**

• **RBI Regulations**: Forex trading through authorized dealers only, comply with FEMA guidelines
• **Tax Treatment**: Forex gains treated as business income, taxed at normal rates
• **Allowed Limits**: 
  - Individuals: Up to $250,000 per year for investment
  - Businesses: As per business requirements with proper documentation
• **Documentation**: Maintain proper records of all forex transactions and purposes
• **Compliance**: Report foreign assets if value exceeds specified limits
• **Professional Advice**: Consult CA for complex forex trading structures

⚠️ **Important**: Ensure compliance with both tax and FEMA regulations to avoid penalties.`,

    'startup-tax': `🚀 **Startup Tax Advice for "${question}":**

• **Business Structure**: 
  - Private Limited Company: Better for funding, tax benefits
  - LLP: Good for professional services, lower compliance
  - Proprietorship: Simple but limited growth potential
• **Startup Benefits**: 
  - 3-year tax holiday under Section 80-IAC (if DPIIT recognized)
  - Exemption from angel tax under certain conditions
  - Faster processing of applications
• **Compliance**: 
  - Regular GST filing
  - TDS compliance for employee salaries
  - Proper board resolutions and documentation
• **Investment**: Maintain proper valuation reports for funding rounds

💡 **Recommendation**: Get DPIIT recognition early to avail startup benefits and exemptions.`,

    'startup-forex-tax': `🚀💱 **Startup Forex Tax Advice for "${question}":**

• **Regulatory Framework**: 
  - Obtain necessary licenses from RBI/SEBI
  - Comply with FEMA regulations for forex operations
  - Maintain authorized dealer relationships
• **Business Structure**: Private Limited Company recommended for forex startups
• **Tax Implications**: 
  - Forex gains taxed as business income
  - Can claim business expenses and depreciation
  - GST applicable on forex services
• **Compliance Requirements**: 
  - Regular reporting to RBI
  - Proper documentation of all transactions
  - Anti-money laundering (AML) compliance
• **Professional Support**: Engage CA and legal advisor familiar with forex regulations

⚠️ **Critical**: Ensure full regulatory compliance before starting operations.`,

    'startup-stock-tax': `🚀📈 **Startup Stock Tax Advice for "${question}":**

• **Business Registration**: 
  - Register as SEBI-compliant entity if providing investment services
  - Obtain necessary licenses for stock trading business
• **Tax Structure**: 
  - Trading profits taxed as business income
  - Can claim business expenses, office rent, technology costs
  - Employee stock options (ESOPs) have specific tax treatment
• **Compliance**: 
  - Regular GST filing on services
  - TDS on employee salaries and contractor payments
  - Proper audit requirements if turnover exceeds limits
• **Record Keeping**: 
  - Detailed trading logs and P&L statements
  - Client transaction records
  - Compliance with audit requirements

💡 **Strategy**: Structure operations to optimize tax efficiency while maintaining full compliance.`,

    'trading-strategy': `📊 **Trading Strategy Advice for "${question}":**

• **Risk Management**: 
  - Never risk more than 1-2% of capital per trade
  - Use stop-losses consistently
  - Diversify across sectors and instruments
• **Market Analysis**: 
  - Combine technical and fundamental analysis
  - Monitor global markets and news events
  - Track sector rotation and market cycles
• **Position Sizing**: 
  - Calculate position size based on risk tolerance
  - Consider volatility when sizing positions
  - Maintain proper risk-reward ratios (minimum 1:2)
• **Indian Market Specifics**: 
  - Monitor FII/DII flows
  - Track government policy announcements
  - Consider monsoon impact on agriculture stocks
• **Continuous Learning**: 
  - Maintain trading journal
  - Review and analyze past trades
  - Stay updated with market developments

🎯 **Key Success Factor**: Discipline and consistency in following your trading plan.`
  };

  return responses[category] || `Thank you for your question: "${question}". I'll provide you with relevant guidance based on current market conditions and best practices. Please consult with a qualified professional for specific advice tailored to your situation.`;
}

// Static file serving
app.use(express.static('.'));

// Serve static files
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/index.html');
});

app.get('/dashboard.html', (req, res) => {
  res.sendFile(__dirname + '/dashboard.html');
});

app.get('/business-dashboard.html', (req, res) => {
  res.sendFile(__dirname + '/business-dashboard.html');
});

app.get('/trader-dashboard.html', (req, res) => {
  res.sendFile(__dirname + '/trader-dashboard.html');
});

app.get('/final-reports.html', (req, res) => {
  res.sendFile(__dirname + '/final-reports.html');
});