import React, { createContext, useState, useContext, useEffect } from 'react';
import pb from '../services/pocketbase';
import { useAuth } from './AuthContext';

const DataContext = createContext();

export function DataProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [income, setIncome] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Load data when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      loadAllData();
    } else {
      // Clear data when logged out
      setCustomers([]);
      setLoans([]);
      setEmployees([]);
      setIncome([]);
      setExpenses([]);
      setSettings(null);
    }
  }, [isAuthenticated]);

  const loadAllData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Load customers
      const customersRes = await pb.getCustomers();
      if (customersRes.success) setCustomers(customersRes.data);
      
      // Load loans
      const loansRes = await pb.getLoans();
      if (loansRes.success) setLoans(loansRes.data);
      
      // Load employees
      const employeesRes = await pb.getEmployees();
      if (employeesRes.success) setEmployees(employeesRes.data);
      
      // Load income
      const incomeRes = await pb.getIncome();
      if (incomeRes.success) setIncome(incomeRes.data);
      
      // Load expenses
      const expensesRes = await pb.getExpenses();
      if (expensesRes.success) setExpenses(expensesRes.data);
      
      // Load settings
      const settingsRes = await pb.getSettings();
      if (settingsRes.success) setSettings(settingsRes.data);
      
    } catch (err) {
      console.error('Error loading data:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // CRUD operations
  const addCustomer = async (customerData) => {
    const result = await pb.createCustomer(customerData);
    if (result.success) {
      setCustomers(prev => [...prev, result.data]);
    }
    return result;
  };

  const updateCustomer = async (id, customerData) => {
    const result = await pb.updateCustomer(id, customerData);
    if (result.success) {
      setCustomers(prev => prev.map(c => c.id === id ? result.data : c));
    }
    return result;
  };

  const deactivateCustomer = async (id) => {
    const result = await pb.updateCustomer(id, { status: 'inactive' });
    if (result.success) {
      setCustomers(prev => prev.map(c => c.id === id ? { ...c, status: 'inactive' } : c));
    }
    return result;
  };

  const addLoan = async (loanData) => {
    const result = await pb.createLoan(loanData);
    if (result.success) {
      setLoans(prev => [...prev, result.data]);
    }
    return result;
  };

  const updateLoan = async (id, loanData) => {
    const result = await pb.updateLoan(id, loanData);
    if (result.success) {
      setLoans(prev => prev.map(l => l.id === id ? result.data : l));
    }
    return result;
  };

  const addIncome = async (incomeData) => {
    const result = await pb.createIncome(incomeData);
    if (result.success) {
      setIncome(prev => [...prev, result.data]);
    }
    return result;
  };

  const addExpense = async (expenseData) => {
    const result = await pb.createExpense(expenseData);
    if (result.success) {
      setExpenses(prev => [...prev, result.data]);
    }
    return result;
  };

  const value = {
    customers,
    loans,
    employees,
    income,
    expenses,
    settings,
    loading,
    error,
    addCustomer,
    updateCustomer,
    deactivateCustomer,
    addLoan,
    updateLoan,
    addIncome,
    addExpense,
    refreshData: loadAllData
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}