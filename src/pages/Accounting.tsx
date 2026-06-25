import { useState, useEffect } from 'react';
import { useApp } from '../AppContext';
import { systemSettings } from '../data/mockData';
import { formatCurrency, cn, formatDate } from '../lib/utils';
import { Search, Filter, Download, Wallet, CreditCard, TrendingDown, TrendingUp, Receipt, X, Building2, Home, CheckCircle2, AlertCircle, Clock, FileText, User, Calendar, DollarSign, Printer, Layers } from 'lucide-react';
import { handlePrint, generateInvoicePDF } from '../lib/pdfService';

export default function Accounting({ defaultTab }: { defaultTab?: 'invoices' | 'expenses' | 'treasuries' }) {
  const [activeTab, setActiveTab] = useState<'invoices' | 'expenses' | 'treasuries'>(defaultTab || 'invoices');

  useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [defaultTab]);

  const { 
    invoices: allInvoices, 
    setInvoices: setAllInvoices, 
    expenses: allExpenses, 
    setExpenses: setAllExpenses, 
    treasuries,
    setTreasuries,
    contracts, 
    tenants, 
    apartments, 
    buildings, 
    setError 
  } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid' | 'overdue'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'rent' | 'deposit' | 'other'>('all');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<'all' | 'maintenance' | 'utilities' | 'salaries' | 'other'>('all');
  const [expenseSortOrder, setExpenseSortOrder] = useState<'asc' | 'desc'>('desc');
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isTreasuryModalOpen, setIsTreasuryModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [selectedExpense, setSelectedExpense] = useState<any>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [newExpense, setNewExpense] = useState({
    category: 'other' as any,
    amount: '',
    date: new Date().toISOString().split('T')[0],
    description: '',
    buildingId: '',
    apartmentId: '',
    treasuryId: ''
  });
  const [newTreasury, setNewTreasury] = useState({
    name: '',
    type: 'cash' as 'cash' | 'bank',
    balance: ''
  });
  const [paymentTreasuryId, setPaymentTreasuryId] = useState('');
  const [newInvoice, setNewInvoice] = useState({
    contractId: '',
    amount: '',
    dueDate: new Date().toISOString().split('T')[0],
    category: 'rent' as any,
    description: ''
  });

  const filteredInvoices = allInvoices.filter(inv => {
    const statusMatch = statusFilter === 'all' || inv.status === statusFilter;
    const categoryMatch = categoryFilter === 'all' || inv.category === categoryFilter;
    
    const { tenant } = getInvoiceDetails(inv);
    const searchMatch = !invoiceSearch || 
      inv.id.toLowerCase().includes(invoiceSearch.toLowerCase()) ||
      tenant?.name.toLowerCase().includes(invoiceSearch.toLowerCase());

    return statusMatch && categoryMatch && searchMatch;
  });
  
  const filteredExpenses = allExpenses
    .filter(exp => {
      const categoryMatch = expenseCategoryFilter === 'all' || exp.category === expenseCategoryFilter;
      const { building, apartment } = getExpenseDetails(exp);
      const searchMatch = !expenseSearch || 
        exp.description.toLowerCase().includes(expenseSearch.toLowerCase()) ||
        building?.name.toLowerCase().includes(expenseSearch.toLowerCase()) ||
        apartment?.apartmentNumber.toLowerCase().includes(expenseSearch.toLowerCase());
      return categoryMatch && searchMatch;
    })
    .sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return expenseSortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

  const totalRevenue = allInvoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + i.amount, 0);
  const totalExpenses = allExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalTreasuryBalance = treasuries.reduce((sum, t) => sum + t.balance, 0);
  const totalVAT = totalRevenue * (systemSettings.vatRate / 100);

  // Performance calculations (Last 12 months vs Previous 12 months)
  const nowForCalc = new Date();
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(nowForCalc.getFullYear() - 1);
  const twoYearsAgo = new Date();
  twoYearsAgo.setFullYear(nowForCalc.getFullYear() - 2);

  const sumInvoicesInRange = (invoices: typeof allInvoices, start: Date, end: Date) => 
    invoices
      .filter(inv => inv.status === 'paid' && new Date(inv.dueDate) >= start && new Date(inv.dueDate) < end)
      .reduce((sum, inv) => sum + inv.amount, 0);

  const sumExpensesInRange = (expenses: typeof allExpenses, start: Date, end: Date) => 
    expenses
      .filter(exp => new Date(exp.date) >= start && new Date(exp.date) < end)
      .reduce((sum, exp) => sum + exp.amount, 0);

  const currentYearRevenue = sumInvoicesInRange(allInvoices, oneYearAgo, nowForCalc);
  const prevYearRevenue = sumInvoicesInRange(allInvoices, twoYearsAgo, oneYearAgo);

  const currentYearExpenses = sumExpensesInRange(allExpenses, oneYearAgo, nowForCalc);
  const prevYearExpenses = sumExpensesInRange(allExpenses, twoYearsAgo, oneYearAgo);

  const currentYearProfit = currentYearRevenue - currentYearExpenses;
  const prevYearProfit = prevYearRevenue - prevYearExpenses;

  const getChange = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 100 : 0;
    return ((current - prev) / prev) * 100;
  };

  const revenueChange = getChange(currentYearRevenue, prevYearRevenue);
  const expensesChange = getChange(currentYearExpenses, prevYearExpenses);
  const profitChange = getChange(currentYearProfit, prevYearProfit);

  const getInvoiceDetails = (invoice: typeof allInvoices[0]) => {
    const contract = contracts.find(c => c.id === invoice.contractId);
    const tenant = tenants.find(t => t.id === contract?.tenantId);
    const apartment = apartments.find(a => a.id === contract?.apartmentId);
    const building = buildings.find(b => b.id === apartment?.buildingId);

    return { contract, tenant, apartment, building };
  };

  const getExpenseDetails = (expense: typeof allExpenses[0]) => {
    const building = buildings.find(b => b.id === expense.buildingId);
    const apartment = apartments.find(a => a.id === expense.apartmentId);
    return { building, apartment };
  };

  const handleAddExpense = () => {
    try {
      if (!newExpense.amount || parseFloat(newExpense.amount) <= 0) throw new Error('يرجى إدخال مبلغ مصروف صحيح');
      if (!newExpense.description.trim()) throw new Error('يرجى إدخال وصف للمصروف');
      if (!newExpense.date) throw new Error('يرجى اختيار التاريخ');
      if (!newExpense.treasuryId) throw new Error('يرجى اختيار الخزينة/الحساب للمصرف');

      const expenseAmount = parseFloat(newExpense.amount);
      const expense: typeof allExpenses[0] = {
        id: `exp-${Date.now()}`,
        category: newExpense.category,
        amount: expenseAmount,
        date: newExpense.date,
        description: newExpense.description,
        buildingId: newExpense.buildingId || undefined,
        apartmentId: newExpense.apartmentId || undefined,
        treasuryId: newExpense.treasuryId
      };

      // Update treasury balance
      const updatedTreasuries = treasuries.map(t => 
        t.id === newExpense.treasuryId ? { ...t, balance: t.balance - expenseAmount } : t
      );

      setTreasuries(updatedTreasuries);
      setAllExpenses([expense, ...allExpenses]);
      setIsExpenseModalOpen(false);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
      setNewExpense({
        category: 'other',
        amount: '',
        date: new Date().toISOString().split('T')[0],
        description: '',
        buildingId: '',
        apartmentId: '',
        treasuryId: ''
      });
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إضافة المصروف');
    }
  };

  const handleAddInvoice = () => {
    try {
      if (!newInvoice.contractId) throw new Error('يرجى اختيار عقد الإيجار');
      if (!newInvoice.amount || parseFloat(newInvoice.amount) <= 0) throw new Error('يرجى إدخال مبلغ الفاتورة');
      if (!newInvoice.dueDate) throw new Error('يرجى تحديد تاريخ الاستحقاق');
      if (!newInvoice.description.trim()) throw new Error('يرجى إدخال وصف للفاتورة');

      const invoice: typeof allInvoices[0] = {
        id: `inv-${Date.now()}`,
        contractId: newInvoice.contractId,
        amount: parseFloat(newInvoice.amount),
        dueDate: newInvoice.dueDate,
        status: 'unpaid',
        category: newInvoice.category,
        description: newInvoice.description
      };

      setAllInvoices([invoice, ...allInvoices]);
      setIsInvoiceModalOpen(false);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
      setNewInvoice({
        contractId: '',
        amount: '',
        dueDate: new Date().toISOString().split('T')[0],
        category: 'rent',
        description: ''
      });
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إصدار الفاتورة');
    }
  };

  const handlePaymentRegistration = (invoiceToPay?: any) => {
    const inv = (invoiceToPay && invoiceToPay.id) ? invoiceToPay : selectedInvoice;
    if (!inv) return;
    if (!paymentTreasuryId) {
      setSelectedInvoice(inv);
      setIsPaymentModalOpen(true);
      return;
    }
    
    try {
      const updatedInvoices = allInvoices.map(invoice => 
        invoice.id === inv.id ? { ...invoice, status: 'paid' as const, treasuryId: paymentTreasuryId } : invoice
      );
      
      const updatedTreasuries = treasuries.map(t => 
        t.id === paymentTreasuryId ? { ...t, balance: t.balance + inv.amount } : t
      );

      setTreasuries(updatedTreasuries);
      setAllInvoices(updatedInvoices);
      
      if (selectedInvoice && selectedInvoice.id === inv.id) {
        setSelectedInvoice({ ...selectedInvoice, status: 'paid', treasuryId: paymentTreasuryId });
      }
      
      setIsPaymentModalOpen(false);
      setPaymentTreasuryId('');
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err: any) {
      setError('حدث خطأ أثناء تسجيل الدفع');
    }
  };

  const handleAddTreasury = () => {
    try {
      if (!newTreasury.name.trim()) throw new Error('يرجى إدخال اسم الخزينة');
      if (!newTreasury.balance || parseFloat(newTreasury.balance) < 0) throw new Error('يرجى إدخال رصيد صحيح');

      const treasury: any = {
        id: `tr-${Date.now()}`,
        name: newTreasury.name,
        type: newTreasury.type,
        balance: parseFloat(newTreasury.balance)
      };

      setTreasuries([...treasuries, treasury]);
      setIsTreasuryModalOpen(false);
      setNewTreasury({ name: '', type: 'cash', balance: '' });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إضافة الخزينة');
    }
  };

  const handleExportExpenses = () => {
    const headers = ['التاريخ', 'الفئة', 'المرتبط بـ', 'الوصف', 'المبلغ', 'الخزينة'];
    const rows = filteredExpenses.map(exp => {
      const { building, apartment } = getExpenseDetails(exp);
      const treasury = treasuries.find(t => t.id === exp.treasuryId);
      const categoryLabel = exp.category === 'maintenance' ? 'صيانة' : 
                      exp.category === 'utilities' ? 'خدمات' : 
                      exp.category === 'salaries' ? 'رواتب' : 'أخرى';
      const association = building ? `${building.name}${apartment ? ` - شقة ${apartment.apartmentNumber}` : ''}` : 'غير مرتبط';
      
      return [
        formatDate(exp.date),
        categoryLabel,
        association,
        `"${exp.description.replace(/"/g, '""')}"`,
        exp.amount,
        treasury?.name || 'غير محدد'
      ];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([`\ufeff${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `مصروفات_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">المالية والحسابات</h2>
          <p className="text-slate-500 text-sm mt-1">إدارة الإيرادات، المصروفات، والتدفقات النقدية</p>
        </div>
        <div className="flex space-x-3 space-x-reverse">
          <button 
            onClick={() => handlePrint()}
            className="flex items-center px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <Download className="w-4 h-4 ml-2" />
            تصدير التقرير
          </button>
          <button 
            onClick={() => {
              if (activeTab === 'invoices') setIsInvoiceModalOpen(true);
              else if (activeTab === 'expenses') setIsExpenseModalOpen(true);
              else setIsTreasuryModalOpen(true);
            }}
            className={cn(
              "bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors",
              activeTab === 'treasuries' && "bg-emerald-600 hover:bg-emerald-700"
            )}
          >
            {activeTab === 'invoices' ? 'إصدار فاتورة' : activeTab === 'expenses' ? 'إضافة مصروف' : 'إضافة خزينة/بنك'}
          </button>
        </div>
      </div>

      {showSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <p className="text-sm font-bold">تم تنفيذ العملية بنجاح</p>
        </div>
      )}

      {/* Performance Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Revenue Card */}
        <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full -translate-y-16 translate-x-16 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10 flex flex-col h-full justify-between">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-blue-500/20 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-blue-400" />
              </div>
              <div className={cn(
                "flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold",
                revenueChange >= 0 ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"
              )}>
                {revenueChange >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {Math.abs(revenueChange).toFixed(1)}%
              </div>
            </div>
            <div>
              <p className="text-slate-400 text-sm font-medium">إجمالي الإيرادات (آخر 12 شهر)</p>
              <h3 className="text-3xl font-black mt-2">{formatCurrency(currentYearRevenue)}</h3>
              <p className="text-xs text-slate-500 mt-2 flex items-center gap-1 italic">
                مقارنة بـ {formatCurrency(prevYearRevenue)} في العام السابق
              </p>
            </div>
          </div>
        </div>

        {/* Expenses Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-lg relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-slate-50 rounded-full -translate-y-16 translate-x-16 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10 flex flex-col h-full justify-between">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
                <TrendingDown className="w-6 h-6 text-slate-500" />
              </div>
              <div className={cn(
                "flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold",
                expensesChange <= 0 ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-600"
              )}>
                {expensesChange <= 0 ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                {Math.abs(expensesChange).toFixed(1)}%
              </div>
            </div>
            <div>
              <p className="text-slate-500 text-sm font-medium">إجمالي المصروفات (آخر 12 شهر)</p>
              <h3 className="text-3xl font-black text-slate-900 mt-2">{formatCurrency(currentYearExpenses)}</h3>
              <p className="text-xs text-slate-400 mt-2 flex items-center gap-1 italic">
                مقارنة بـ {formatCurrency(prevYearExpenses)} في العام السابق
              </p>
            </div>
          </div>
        </div>

        {/* Net Profit Card */}
        <div className="bg-emerald-600 text-white p-6 rounded-2xl shadow-xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-16 translate-x-16 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10 flex flex-col h-full justify-between">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-white" />
              </div>
              <div className={cn(
                "flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-white/20",
                profitChange >= 0 ? "text-white" : "text-red-100"
              )}>
                {profitChange >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {Math.abs(profitChange).toFixed(1)}%
              </div>
            </div>
            <div>
              <p className="text-emerald-100 text-sm font-medium">صافي الربح (آخر 12 شهر)</p>
              <h3 className="text-3xl font-black mt-2">{formatCurrency(currentYearProfit)}</h3>
              <p className="text-xs text-emerald-100/60 mt-2 flex items-center gap-1 italic">
                مقارنة بـ {formatCurrency(prevYearProfit)} في العام السابق
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-slate-400 mt-2 mb-4">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-[10px] font-bold uppercase tracking-widest px-4">الإجماليات الكلية</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50 rounded-full -translate-y-12 translate-x-12 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-emerald-600" />
              </div>
              <span className="text-xs font-bold text-emerald-600 bg-emerald-100 px-2 py-1 rounded-full">+12%</span>
            </div>
            <p className="text-sm font-medium text-slate-500">الإيرادات المحصلة</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(totalRevenue)}</p>
          </div>
        </div>
 
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-red-50 rounded-full -translate-y-12 translate-x-12 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
                <TrendingDown className="w-5 h-5 text-red-600" />
              </div>
              <span className="text-xs font-bold text-red-600 bg-red-100 px-2 py-1 rounded-full">-5%</span>
            </div>
            <p className="text-sm font-medium text-slate-500">إجمالي المصروفات</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(totalExpenses)}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50 rounded-full -translate-y-12 translate-x-12 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Wallet className="w-5 h-5 text-blue-600" />
              </div>
              <button 
                onClick={() => setActiveTab('treasuries')}
                className="text-[10px] font-bold text-blue-600 hover:underline"
              >
                عرض الكل
              </button>
            </div>
            <p className="text-sm font-medium text-slate-500">إجمالي أرصدة الخزائن</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(totalTreasuryBalance)}</p>
          </div>
        </div>
 
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50 rounded-full -translate-y-12 translate-x-12 transition-transform group-hover:scale-110 duration-500" />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                <Receipt className="w-5 h-5 text-amber-600" />
              </div>
              <span className="text-xs font-bold text-amber-600 bg-amber-100 px-2 py-1 rounded-full">{systemSettings.vatRate}%</span>
            </div>
            <p className="text-sm font-medium text-slate-500">الضريبة المستحقة</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(totalVAT)}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-slate-200">
          <button 
            onClick={() => setActiveTab('invoices')}
            className={cn(
              "px-6 py-4 text-sm font-bold transition-colors border-b-2",
              activeTab === 'invoices' ? "border-blue-600 text-blue-600 bg-blue-50/30" : "border-transparent text-slate-500 hover:text-slate-700"
            )}
          >
            الفواتير (الإيرادات)
          </button>
          <button 
            onClick={() => setActiveTab('expenses')}
            className={cn(
              "px-6 py-4 text-sm font-bold transition-colors border-b-2",
              activeTab === 'expenses' ? "border-blue-600 text-blue-600 bg-blue-50/30" : "border-transparent text-slate-500 hover:text-slate-700"
            )}
          >
            المصروفات
          </button>
          <button 
            onClick={() => setActiveTab('treasuries')}
            className={cn(
              "px-6 py-4 text-sm font-bold transition-colors border-b-2",
              activeTab === 'treasuries' ? "border-blue-600 text-blue-600 bg-blue-50/30" : "border-transparent text-slate-500 hover:text-slate-700"
            )}
          >
            الخزائن والبنوك
          </button>
        </div>

        {activeTab === 'invoices' ? (
          <>
            {/* Toolbar */}
            <div className="p-4 border-b border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-72">
                    <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="ابحث برقم الفاتورة أو اسم الساكن..." 
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      className="w-full pl-4 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <button 
                    onClick={() => {
                      setStatusFilter('overdue');
                      setInvoiceSearch('');
                    }}
                    className={cn(
                      "px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all shrink-0",
                      statusFilter === 'overdue' 
                        ? "bg-red-600 text-white shadow-lg shadow-red-200 ring-2 ring-red-100" 
                        : "bg-red-50 text-red-600 hover:bg-red-100 border border-red-100"
                    )}
                  >
                    <AlertCircle className="w-4 h-4" />
                    <span>المتأخرات</span>
                    {allInvoices.filter(i => i.status === 'overdue').length > 0 && (
                      <span className="bg-red-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                        {allInvoices.filter(i => i.status === 'overdue').length}
                      </span>
                    )}
                  </button>
                </div>
                
                <div className="flex items-center space-x-2 space-x-reverse w-full sm:w-auto overflow-x-auto pb-2 sm:pb-0">
                  <Filter className="w-4 h-4 text-slate-400 ml-2 shrink-0" />
                  <span className="text-sm text-slate-500 ml-2 shrink-0">الحالة:</span>
                  {(['all', 'paid', 'unpaid', 'overdue'] as const).map(status => (
                    <button
                      key={status}
                      onClick={() => setStatusFilter(status)}
                      className={cn(
                        "px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors",
                        statusFilter === status 
                          ? "bg-blue-600 text-white" 
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      )}
                    >
                      {status === 'all' ? 'الكل' : 
                       status === 'paid' ? 'مدفوع' : 
                       status === 'unpaid' ? 'غير مدفوع' : 'متأخر'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <Layers className="w-4 h-4 text-slate-400 ml-2" />
                <span className="text-sm text-slate-500 ml-2">فئة الفاتورة:</span>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as any)}
                  className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 transition-all font-medium"
                >
                  <option value="all">كل الفئات</option>
                  <option value="rent">إيجار</option>
                  <option value="deposit">تأمين</option>
                  <option value="other">أخرى</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">رقم الفاتورة</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الساكن</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الفئة</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الوصف</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">تاريخ الاستحقاق</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">المبلغ</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الحالة</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredInvoices.map(invoice => {
                    const { tenant, apartment, building } = getInvoiceDetails(invoice);
                    return (
                      <tr key={invoice.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                          #{invoice.id.toUpperCase()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-slate-900">{tenant?.name}</div>
                          <div className="text-xs text-slate-500">{building?.name} - شقة {apartment?.apartmentNumber}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                            invoice.category === 'rent' ? "bg-blue-50 border-blue-100 text-blue-700" :
                            invoice.category === 'deposit' ? "bg-amber-50 border-amber-100 text-amber-700" :
                            "bg-slate-50 border-slate-200 text-slate-600"
                          )}>
                            {invoice.category === 'rent' ? 'إيجار' : invoice.category === 'deposit' ? 'تأمين' : 'أخرى'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {invoice.description}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {formatDate(invoice.dueDate)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900">
                          {formatCurrency(invoice.amount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={cn(
                            "px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full",
                            invoice.status === 'paid' && "bg-emerald-100 text-emerald-800",
                            invoice.status === 'unpaid' && "bg-slate-100 text-slate-800",
                            invoice.status === 'overdue' && "bg-red-100 text-red-800"
                          )}>
                            {invoice.status === 'paid' ? 'مدفوع' : invoice.status === 'unpaid' ? 'غير مدفوع' : 'متأخر'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                          <div className="flex items-center gap-3">
                            <button 
                              onClick={() => setSelectedInvoice(invoice)}
                              className="text-blue-600 hover:text-blue-900 font-medium"
                            >
                              عرض
                            </button>
                            {invoice.status !== 'paid' && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePaymentRegistration(invoice);
                                }}
                                className="text-emerald-600 hover:text-emerald-900 font-medium"
                              >
                                تسجيل دفع
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : activeTab === 'expenses' ? (
          <>
            {/* Toolbar */}
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-72">
                  <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="ابحث في المصروفات..." 
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                    className="w-full pl-4 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <select
                  value={expenseCategoryFilter}
                  onChange={(e) => setExpenseCategoryFilter(e.target.value as any)}
                  className="bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 transition-all font-medium"
                >
                  <option value="all">كل الفئات</option>
                  <option value="maintenance">صيانة</option>
                  <option value="utilities">خدمات</option>
                  <option value="salaries">رواتب</option>
                  <option value="other">أخرى</option>
                </select>
                <button
                  onClick={() => setExpenseSortOrder(expenseSortOrder === 'desc' ? 'asc' : 'desc')}
                  className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
                  title={expenseSortOrder === 'desc' ? 'ترتيب من الأحدث للأقدم' : 'ترتيب من الأقدم للأحدث'}
                >
                  <Calendar className="w-4 h-4" />
                  <span>{expenseSortOrder === 'desc' ? 'الأحدث' : 'الأقدم'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button 
                  onClick={handleExportExpenses}
                  disabled={filteredExpenses.length === 0}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm font-bold hover:bg-emerald-100 transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  تصدير CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">التاريخ</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الفئة</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">المرتبط بـ</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الوصف</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">المبلغ</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">الخزينة</th>
                    <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredExpenses.map(expense => {
                    const { building, apartment } = getExpenseDetails(expense);
                    const treasury = treasuries.find(t => t.id === expense.treasuryId);
                    return (
                      <tr key={expense.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {formatDate(expense.date)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={cn(
                            "px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full",
                            expense.category === 'maintenance' && "bg-amber-100 text-amber-800",
                            expense.category === 'utilities' && "bg-blue-100 text-blue-800",
                            expense.category === 'salaries' && "bg-emerald-100 text-emerald-800",
                            expense.category === 'other' && "bg-slate-100 text-slate-800"
                          )}>
                            {expense.category === 'maintenance' ? 'صيانة' : 
                             expense.category === 'utilities' ? 'خدمات' : 
                             expense.category === 'salaries' ? 'رواتب' : 'أخرى'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {building ? (
                            <div className="text-xs text-slate-600">
                              <div className="flex items-center">
                                <Building2 className="w-3 h-3 ml-1 text-slate-400" />
                                {building.name}
                              </div>
                              {apartment && (
                                <div className="flex items-center mt-0.5">
                                  <Home className="w-3 h-3 ml-1 text-slate-400" />
                                  شقة {apartment.apartmentNumber}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">غير مرتبط</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {expense.description}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-red-600">
                          {formatCurrency(expense.amount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {treasury?.name || 'غير محدد'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                          <button 
                            onClick={() => setSelectedExpense(expense)}
                            className="text-blue-600 hover:text-blue-900 font-medium"
                          >
                            عرض
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {treasuries.map(t => (
                <div key={t.id} className="bg-slate-50 p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between mb-4">
                    <div className={cn(
                      "w-12 h-12 rounded-xl flex items-center justify-center",
                      t.type === 'cash' ? "bg-amber-100 text-amber-600" : "bg-blue-100 text-blue-600"
                    )}>
                      {t.type === 'cash' ? <Wallet className="w-6 h-6" /> : <CreditCard className="w-6 h-6" />}
                    </div>
                    <span className={cn(
                      "text-[10px] px-2 py-1 rounded-full font-bold uppercase",
                      t.type === 'cash' ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
                    )}>
                      {t.type === 'cash' ? 'نقدي' : 'بنكي'}
                    </span>
                  </div>
                  <h4 className="text-lg font-bold text-slate-800 mb-1">{t.name}</h4>
                  <p className="text-xs text-slate-500 mb-4">الرصيد الحالي المتوفر</p>
                  <p className={cn(
                    "text-2xl font-bold",
                    t.balance >= 0 ? "text-emerald-600" : "text-red-600"
                  )}>
                    {formatCurrency(t.balance)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إضافة مصروف جديد</h3>
              <button 
                onClick={() => setIsExpenseModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">الفئة</label>
                  <select 
                    value={newExpense.category}
                    onChange={(e) => setNewExpense({...newExpense, category: e.target.value as any})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="maintenance">صيانة</option>
                    <option value="utilities">خدمات</option>
                    <option value="salaries">رواتب</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">المبلغ</label>
                  <input 
                    type="number"
                    value={newExpense.amount}
                    onChange={(e) => setNewExpense({...newExpense, amount: e.target.value})}
                    placeholder="0.00"
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">التاريخ</label>
                <input 
                  type="date"
                  value={newExpense.date}
                  onChange={(e) => setNewExpense({...newExpense, date: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">العقار (اختياري)</label>
                  <select 
                    value={newExpense.buildingId}
                    onChange={(e) => setNewExpense({...newExpense, buildingId: e.target.value, apartmentId: ''})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">غير مرتبط بعقار</option>
                    {buildings.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">الشقة (اختياري)</label>
                  <select 
                    value={newExpense.apartmentId}
                    onChange={(e) => setNewExpense({...newExpense, apartmentId: e.target.value})}
                    disabled={!newExpense.buildingId}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                  >
                    <option value="">غير مرتبط بشقة</option>
                    {apartments
                      .filter(a => a.buildingId === newExpense.buildingId)
                      .map(a => (
                        <option key={a.id} value={a.id}>شقة {a.apartmentNumber}</option>
                      ))
                    }
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">الخزينة المسحوب منها</label>
                <select 
                  value={newExpense.treasuryId}
                  onChange={(e) => setNewExpense({...newExpense, treasuryId: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">اختر الخزينة...</option>
                  {treasuries.map(t => (
                    <option key={t.id} value={t.id}>{t.name} (الرصيد: {formatCurrency(t.balance)})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">الوصف</label>
                <textarea 
                  value={newExpense.description}
                  onChange={(e) => setNewExpense({...newExpense, description: e.target.value})}
                  placeholder="أدخل وصف المصروف..."
                  rows={3}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="p-6 bg-slate-50 border-t border-slate-100 flex space-x-3 space-x-reverse">
              <button 
                onClick={handleAddExpense}
                className="flex-1 bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700 transition-colors"
              >
                حفظ المصروف
              </button>
              <button 
                onClick={() => setIsExpenseModalOpen(false)}
                className="flex-1 bg-white border border-slate-200 text-slate-600 py-2 rounded-lg font-bold hover:bg-slate-50 transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Invoice Modal */}
      {isInvoiceModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إصدار فاتورة جديدة</h3>
              <button 
                onClick={() => setIsInvoiceModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            
            <form onSubmit={(e) => { e.preventDefault(); handleAddInvoice(); }} className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">عقد الإيجار</label>
                <select 
                  required 
                  value={newInvoice.contractId}
                  onChange={(e) => setNewInvoice({...newInvoice, contractId: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">اختر العقد</option>
                  {contracts.filter(c => c.status === 'active').map(c => (
                    <option key={c.id} value={c.id}>
                      عقد #{c.id} - {tenants.find(t => t.id === c.tenantId)?.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">المبلغ</label>
                  <input 
                    type="number" 
                    required 
                    value={newInvoice.amount}
                    onChange={(e) => setNewInvoice({...newInvoice, amount: e.target.value})}
                    placeholder="0.00" 
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">الفئة</label>
                  <select 
                    required 
                    value={newInvoice.category}
                    onChange={(e) => setNewInvoice({...newInvoice, category: e.target.value as any})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="rent">إيجار</option>
                    <option value="deposit">تأمين</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">تاريخ الاستحقاق</label>
                <input 
                  type="date" 
                  required 
                  value={newInvoice.dueDate}
                  onChange={(e) => setNewInvoice({...newInvoice, dueDate: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">الوصف</label>
                <input 
                  type="text" 
                  required 
                  value={newInvoice.description}
                  onChange={(e) => setNewInvoice({...newInvoice, description: e.target.value})}
                  placeholder="مثال: إيجار شهر مارس 2024" 
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>

              <div className="pt-4 flex space-x-3 space-x-reverse">
                <button type="submit" className="flex-1 bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700 transition-colors">إصدار الفاتورة</button>
                <button type="button" onClick={() => setIsInvoiceModalOpen(false)} className="flex-1 bg-white border border-slate-200 text-slate-600 py-2 rounded-lg font-bold hover:bg-slate-50 transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Details Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-800">فاتورة #{selectedInvoice.id.toUpperCase()}</h3>
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                    selectedInvoice.status === 'paid' && "bg-emerald-100 text-emerald-700",
                    selectedInvoice.status === 'unpaid' && "bg-slate-100 text-slate-700",
                    selectedInvoice.status === 'overdue' && "bg-red-100 text-red-700"
                  )}>
                    {selectedInvoice.status === 'paid' ? 'مدفوعة' : selectedInvoice.status === 'unpaid' ? 'غير مدفوعة' : 'متأخرة'}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedInvoice(null)} className="p-2 hover:bg-white rounded-full transition-colors border border-transparent hover:border-slate-200">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center"><User className="w-3 h-3 ml-1" /> الساكن</p>
                    <p className="font-bold text-slate-900">{getInvoiceDetails(selectedInvoice).tenant?.name}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center">فئة الفاتورة</p>
                    <span className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                      selectedInvoice.category === 'rent' ? "bg-blue-50 border-blue-100 text-blue-700" :
                      selectedInvoice.category === 'deposit' ? "bg-amber-50 border-amber-100 text-amber-700" :
                      "bg-slate-50 border-slate-200 text-slate-600"
                    )}>
                      {selectedInvoice.category === 'rent' ? 'إيجار' : selectedInvoice.category === 'deposit' ? 'تأمين' : 'أخرى'}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center"><Building2 className="w-3 h-3 ml-1" /> العقار / الشقة</p>
                    <p className="font-bold text-slate-900">
                      {getInvoiceDetails(selectedInvoice).building?.name} - شقة {getInvoiceDetails(selectedInvoice).apartment?.apartmentNumber}
                    </p>
                  </div>
                </div>
                <div className="space-y-4 text-left">
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center justify-end">تاريخ الاستحقاق <Calendar className="w-3 h-3 mr-1" /></p>
                    <p className="font-bold text-slate-900">{formatDate(selectedInvoice.dueDate)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center justify-end">المبلغ الإجمالي <DollarSign className="w-3 h-3 mr-1" /></p>
                    <p className="text-xl font-bold text-blue-600">{formatCurrency(selectedInvoice.amount)}</p>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-xs text-slate-500 mb-1">الوصف</p>
                <p className="text-sm text-slate-700">{selectedInvoice.description}</p>
                {selectedInvoice.status === 'paid' && selectedInvoice.treasuryId && (
                  <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">تم الإيداع في:</span>
                    <span className="text-emerald-600 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      {treasuries.find(t => t.id === selectedInvoice.treasuryId)?.name}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => generateInvoicePDF(selectedInvoice, getInvoiceDetails(selectedInvoice))}
                  className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl font-bold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" /> تحميل PDF
                </button>
                <button 
                  onClick={() => handlePrint()}
                  className="flex-1 bg-white border border-slate-200 text-slate-700 py-2.5 rounded-xl font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" /> طباعة
                </button>
                {selectedInvoice.status !== 'paid' && (
                  <button 
                    onClick={() => handlePaymentRegistration()}
                    className="flex-1 bg-emerald-600 text-white py-2.5 rounded-xl font-bold hover:bg-emerald-700 transition-colors"
                  >
                    تسجيل دفع
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Record Payment Modal */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-emerald-50/50">
              <h3 className="text-xl font-bold text-emerald-800">تسجيل دفع الفاتورة</h3>
              <button 
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-2 hover:bg-white rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              <div className="bg-white p-4 rounded-xl border border-emerald-100">
                <p className="text-xs text-slate-500 mb-1">فاتورة رقم #{selectedInvoice?.id.toUpperCase()}</p>
                <p className="text-lg font-bold text-slate-900 mb-2">{selectedInvoice?.description}</p>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-500">المبلغ المستحق:</span>
                  <span className="text-xl font-bold text-emerald-600">{formatCurrency(selectedInvoice?.amount)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">إيداع في خزينة/حساب:</label>
                <select 
                  value={paymentTreasuryId}
                  onChange={(e) => setPaymentTreasuryId(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">اختر الخزينة...</option>
                  {treasuries.map(t => (
                    <option key={t.id} value={t.id}>{t.name} (الرصيد: {formatCurrency(t.balance)})</option>
                  ))}
                </select>
              </div>

              <button 
                onClick={() => handlePaymentRegistration()}
                disabled={!paymentTreasuryId}
                className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:shadow-none"
              >
                تأكيد العملية وتسجيل الدفع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Treasury Modal */}
      {isTreasuryModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إضافة خزينة أو حساب بنكي</h3>
              <button 
                onClick={() => setIsTreasuryModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">اسم الخزينة / الحساب</label>
                <input 
                  type="text"
                  value={newTreasury.name}
                  onChange={(e) => setNewTreasury({...newTreasury, name: e.target.value})}
                  placeholder="مثال: الخزينة الفرعية، بنك الاستثمار..."
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">النوع</label>
                <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => setNewTreasury({...newTreasury, type: 'cash'})}
                    className={cn(
                      "flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all border",
                      newTreasury.type === 'cash' ? "bg-amber-50 border-amber-200 text-amber-700 ring-2 ring-amber-500/10" : "bg-white border-slate-200 text-slate-500"
                    )}
                  >
                    <Wallet className="w-4 h-4" /> نقدي
                  </button>
                  <button 
                    onClick={() => setNewTreasury({...newTreasury, type: 'bank'})}
                    className={cn(
                      "flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all border",
                      newTreasury.type === 'bank' ? "bg-blue-50 border-blue-200 text-blue-700 ring-2 ring-blue-500/10" : "bg-white border-slate-200 text-slate-500"
                    )}
                  >
                    <CreditCard className="w-4 h-4" /> بنكي
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">الرصيد الافتتاحي</label>
                <input 
                  type="number"
                  value={newTreasury.balance}
                  onChange={(e) => setNewTreasury({...newTreasury, balance: e.target.value})}
                  placeholder="0.00"
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button 
                onClick={handleAddTreasury}
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/20 mt-4"
              >
                إضافة الحساب
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Expense Details Modal */}
      {selectedExpense && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center text-red-600">
                  <TrendingDown className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-800">تفاصيل المصروف</h3>
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border",
                    selectedExpense.category === 'maintenance' ? "bg-amber-50 border-amber-100 text-amber-700" :
                    selectedExpense.category === 'utilities' ? "bg-blue-50 border-blue-100 text-blue-700" :
                    selectedExpense.category === 'salaries' ? "bg-emerald-50 border-emerald-100 text-emerald-700" :
                    "bg-slate-50 border-slate-200 text-slate-600"
                  )}>
                    {selectedExpense.category === 'maintenance' ? 'صيانة' : 
                     selectedExpense.category === 'utilities' ? 'خدمات' : 
                     selectedExpense.category === 'salaries' ? 'رواتب' : 'أخرى'}
                  </span>
                </div>
              </div>
              <button 
                onClick={() => setSelectedExpense(null)} 
                className="p-2 hover:bg-white rounded-full transition-colors border border-transparent hover:border-slate-200"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center"><Calendar className="w-3 h-3 ml-1" /> التاريخ</p>
                    <p className="font-bold text-slate-900">{formatDate(selectedExpense.date)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center"><Wallet className="w-3 h-3 ml-1" /> الخزينة/الحساب</p>
                    <p className="font-bold text-slate-900">
                      {treasuries.find(t => t.id === selectedExpense.treasuryId)?.name || 'غير محدد'}
                    </p>
                  </div>
                </div>
                <div className="space-y-4 text-left">
                  <div>
                    <p className="text-xs text-slate-500 mb-1 flex items-center justify-end">المبلغ <DollarSign className="w-3 h-3 mr-1" /></p>
                    <p className="text-2xl font-black text-red-600">{formatCurrency(selectedExpense.amount)}</p>
                  </div>
                </div>
              </div>

              {(selectedExpense.buildingId || selectedExpense.apartmentId) && (
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest border-b border-slate-200 pb-2">الارتباط</h4>
                  <div className="grid grid-cols-2 gap-4">
                    {selectedExpense.buildingId && (
                      <div>
                        <p className="text-[10px] text-slate-500 mb-1">العقار</p>
                        <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          {buildings.find(b => b.id === selectedExpense.buildingId)?.name}
                        </div>
                      </div>
                    )}
                    {selectedExpense.apartmentId && (
                      <div>
                        <p className="text-[10px] text-slate-500 mb-1">الوحدة / الشقة</p>
                        <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                          <Home className="w-4 h-4 text-slate-400" />
                          شقة {apartments.find(a => a.id === selectedExpense.apartmentId)?.apartmentNumber}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-xs text-slate-500 mb-1">الوصف والبيان</p>
                <p className="text-sm text-slate-700 leading-relaxed font-medium">{selectedExpense.description}</p>
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => handlePrint()}
                  className="flex-1 bg-white border border-slate-200 text-slate-700 py-3 rounded-xl font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" /> طباعة الإيصال
                </button>
                <button 
                  onClick={() => setSelectedExpense(null)}
                  className="flex-1 bg-slate-900 text-white py-3 rounded-xl font-bold hover:bg-slate-800 transition-colors"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}