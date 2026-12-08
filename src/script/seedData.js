/**
 * Rant Microfinance - PocketBase Seed Data
 * 
 * Run this ONCE after setting up PocketBase to populate demo data.
 * Update PB_URL if your PocketBase runs on a different port.
 * 
 * Usage: node src/script/seedData.js
 */

const PB_URL = 'http://localhost:8090';

async function pbFetch(path, method = 'GET', body = null) {
  const res = await fetch(`${PB_URL}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : null,
  });
  return res.json();
}

async function seed() {
  console.log('Seeding Rant Microfinance demo data...\n');

  // 1. Authenticate as admin
  const auth = await pbFetch('/admins/auth-with-password', 'POST', {
    identity: 'admin@Rant.com', password: 'adminpassword123'
  });
  const token = auth.token;
  console.log('✓ Authenticated as admin');

  // Helper with auth token
  const api = async (path, method, body) => {
    const res = await fetch(`${PB_URL}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'Authorization': token },
      body: body ? JSON.stringify(body) : null,
    });
    return res.json();
  };

  // 2. Create app user
  await api('/collections/users/records', 'POST', {
    username: 'admin', email: 'admin@Rant.com',
    password: 'password', passwordConfirm: 'password',
    name: 'Administrator'
  });
  console.log('✓ Created app user (admin/password)');

  // 3. Settings
  await api('/collections/settings/records', 'POST', {
    institutionName: 'Demo SACCO',
    currency: 'GHS',
    loanInterestRate: 18,
    savingsInterestRate: 4,
    sharePrice: 50,
    maxLoanMultiplier: 3,
    address: '123 Main Street, Accra',
    phone: '0302-123456',
    email: 'info@demosacco.org',
    openingCapital: 0,
  });
  console.log('✓ Created settings');

  // 4. Customers
  const customerData = [
    { memberId: 'M-001', name: 'Kwame Asante', phone: '0550-111222', joined: '2021-03-15', status: 'active', savings: 2450, shares: 800, nationalId: 'GHA-001', address: 'Accra' },
    { memberId: 'M-002', name: 'Abena Mensah', phone: '0244-333444', joined: '2020-07-22', status: 'active', savings: 1800, shares: 400, nationalId: 'GHA-002', address: 'Kumasi' },
    { memberId: 'M-003', name: 'Kofi Boateng', phone: '0277-555666', joined: '2019-11-01', status: 'active', savings: 3100, shares: 1200, nationalId: 'GHA-003', address: 'Takoradi' },
    { memberId: 'M-004', name: 'Ama Darko', phone: '0200-777888', joined: '2022-01-10', status: 'inactive', savings: 650, shares: 200, nationalId: 'GHA-004', address: 'Cape Coast' },
    { memberId: 'M-005', name: 'Yaw Osei', phone: '0302-999000', joined: '2021-08-05', status: 'active', savings: 4200, shares: 1600, nationalId: 'GHA-005', address: 'Tamale' },
  ];

  const createdCustomers = [];
  for (const c of customerData) {
    const r = await api('/collections/customers/records', 'POST', c);
    createdCustomers.push(r);
    console.log(`✓ Customer: ${c.name}`);
  }

  // 5. Loans
  const loans = [
    { loanId: 'L-2024-001', customerId: createdCustomers[0].id, customer: 'Kwame Asante', amount: 5000, balance: 3200, rate: 18, term: 12, disbursed: '2024-01-15', status: 'active', purpose: 'Business capital', security: 'Land title' },
    { loanId: 'L-2024-002', customerId: createdCustomers[2].id, customer: 'Kofi Boateng', amount: 8000, balance: 8000, rate: 18, term: 24, disbursed: null, status: 'pending', purpose: 'Farm equipment' },
    { loanId: 'L-2023-018', customerId: createdCustomers[1].id, customer: 'Abena Mensah', amount: 2000, balance: 0, rate: 15, term: 6, disbursed: '2023-06-01', status: 'closed', purpose: 'Education fees' },
    { loanId: 'L-2024-003', customerId: createdCustomers[4].id, customer: 'Yaw Osei', amount: 10000, balance: 7500, rate: 18, term: 18, disbursed: '2024-02-01', status: 'active', purpose: 'Shop expansion', security: 'Vehicle' },
  ];
  for (const l of loans) { await api('/collections/loans/records', 'POST', l); console.log(`✓ Loan: ${l.loanId}`); }

  // 6. Employees
  const emps = [
    { empId: 'E-001', name: 'Peter Mensah', role: 'Manager', dept: 'Administration', joined: '2018-04-01', status: 'current', phone: '0244-100200' },
    { empId: 'E-002', name: 'Sarah Asare', role: 'Loan Officer', dept: 'Credit', joined: '2019-09-15', status: 'current', phone: '0550-300400' },
    { empId: 'E-003', name: 'Michael Owusu', role: 'Accountant', dept: 'Finance', joined: '2020-01-20', status: 'current', phone: '0277-500600' },
  ];
  for (const e of emps) { await api('/collections/employees/records', 'POST', e); console.log(`✓ Employee: ${e.name}`); }

  // 7. Income
  const incomeEntries = [
    { date: '2025-02-01', category: 'Loan Interest', description: 'Feb interest collections', amount: 1250 },
    { date: '2025-02-05', category: 'Application Fees', description: 'Loan application fees', amount: 75 },
    { date: '2025-02-10', category: 'Membership Fees', description: 'Annual membership fees', amount: 200 },
    { date: '2025-03-01', category: 'Loan Interest', description: 'March interest collections', amount: 1100 },
    { date: '2025-03-05', category: 'Loan Repayment', description: 'L-2024-001 payment', amount: 500 },
  ];
  for (const i of incomeEntries) { await api('/collections/income/records', 'POST', i); console.log(`✓ Income: ${i.category}`); }

  // 8. Expenses
  const expEntries = [
    { date: '2025-02-02', category: 'Salaries', description: 'February payroll', amount: 3500 },
    { date: '2025-02-08', category: 'Utilities', description: 'Electricity & Internet', amount: 280 },
    { date: '2025-02-15', category: 'Stationery', description: 'Office supplies', amount: 95 },
    { date: '2025-03-02', category: 'Salaries', description: 'March payroll', amount: 3500 },
  ];
  for (const e of expEntries) { await api('/collections/expenses/records', 'POST', e); console.log(`✓ Expense: ${e.category}`); }

  console.log('\n✅ Seed complete! Login with admin / password');
}

seed().catch(err => { console.error('❌ Seed failed:', err); process.exit(1); });
