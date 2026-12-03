export const MOCK = {
  customers: [
    { id: 1, memberId: "M-001", name: "Amara Nakato", phone: "0772-123456", joined: "2021-03-15", status: "active", savings: 2450000, shares: 800000 },
    { id: 2, memberId: "M-002", name: "Joseph Ssemwanga", phone: "0701-654321", joined: "2020-07-22", status: "active", savings: 1800000, shares: 400000 },
    { id: 3, memberId: "M-003", name: "Grace Namukasa", phone: "0785-987654", joined: "2019-11-01", status: "active", savings: 3100000, shares: 1200000 },
    { id: 4, memberId: "M-004", name: "David Kizito", phone: "0757-246810", joined: "2022-01-10", status: "inactive", savings: 650000, shares: 200000 },
    { id: 5, memberId: "M-005", name: "Ruth Namutebi", phone: "0703-135791", joined: "2021-08-05", status: "active", savings: 4200000, shares: 1600000 },
  ],
  loans: [
    { id: 1, loanId: "L-2024-001", customerId: 1, customer: "Amara Nakato", amount: 5000000, balance: 3200000, rate: 18, term: 12, disbursed: "2024-01-15", nextDue: "2025-03-15", status: "active" },
    { id: 2, loanId: "L-2024-002", customerId: 3, customer: "Grace Namukasa", amount: 8000000, balance: 8000000, rate: 18, term: 24, disbursed: null, nextDue: null, status: "pending" },
    { id: 3, loanId: "L-2023-018", customerId: 2, customer: "Joseph Ssemwanga", amount: 2000000, balance: 0, rate: 15, term: 6, disbursed: "2023-06-01", nextDue: null, status: "closed" },
    { id: 4, loanId: "L-2024-003", customerId: 5, customer: "Ruth Namutebi", amount: 10000000, balance: 7500000, rate: 18, term: 18, disbursed: "2024-02-01", nextDue: "2025-03-01", status: "active" },
  ],
  employees: [
    { id: 1, empId: "E-001", name: "Peter Lukyamuzi", role: "Manager", dept: "Administration", joined: "2018-04-01", status: "current" },
    { id: 2, empId: "E-002", name: "Sarah Nantume", role: "Loan Officer", dept: "Credit", joined: "2019-09-15", status: "current" },
    { id: 3, empId: "E-003", name: "Michael Wasswa", role: "Accountant", dept: "Finance", joined: "2020-01-20", status: "current" },
  ],
  income: [
    { id: 1, date: "2025-02-01", category: "Loan Interest", description: "February interest collections", amount: 1250000 },
    { id: 2, date: "2025-02-05", category: "Application Fees", description: "New loan application fees", amount: 75000 },
    { id: 3, date: "2025-02-10", category: "Membership Fees", description: "Annual membership fees", amount: 200000 },
  ],
  expenses: [
    { id: 1, date: "2025-02-02", category: "Salaries", description: "February payroll", amount: 3500000 },
    { id: 2, date: "2025-02-08", category: "Utilities", description: "Electricity & Internet", amount: 280000 },
    { id: 3, date: "2025-02-15", category: "Stationery", description: "Office supplies", amount: 95000 },
  ],
  settings: {
    institutionName: "Luweero Diocese SACCO",
    currency: "GHS",
    loanInterestRate: 18,
    savingsInterestRate: 4,
    sharePrice: 50000,
    maxLoanMultiplier: 3,
  }
};