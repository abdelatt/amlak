import React, { useState, useMemo } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ComposedChart, Line, Area
} from 'recharts';
import { useApp } from '../AppContext';
import { format, subMonths, startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';
import { TrendingUp, TrendingDown, DollarSign, Building2, Calendar, Filter, PieChart as PieChartIcon, Download, FileText, Users, Receipt, Briefcase } from 'lucide-react';
import { formatCurrency, cn, formatDate } from '../lib/utils';
import { handlePrint } from '../lib/pdfService';

type ReportTab = 'income' | 'owners' | 'receivables' | 'buildings' | 'payments';

export default function Reports() {
  const { buildings, invoices, expenses, contracts, apartments, owners, tenants } = useApp();
  const [activeTab, setActiveTab] = useState<ReportTab>('income');
  const [selectedBuilding, setSelectedBuilding] = useState<string>('all');
  const [dateRange, setDateRange] = useState<number>(6); // Last 6 months
  const [receivablesStatusFilter, setReceivablesStatusFilter] = useState<'all' | 'unpaid' | 'overdue'>('all');
  const [receivablesSortOrder, setReceivablesSortOrder] = useState<'asc' | 'desc'>('asc');

  const incomeData = useMemo(() => {
    const months = Array.from({ length: dateRange }, (_, i) => {
      const date = subMonths(new Date(), i);
      return {
        month: format(date, 'yyyy-MM'),
        label: format(date, 'MMM yyyy'),
        income: 0,
        expenses: 0,
        profit: 0
      };
    }).reverse();

    const filteredInvoices = selectedBuilding === 'all' 
      ? invoices 
      : invoices.filter(inv => {
          const contract = contracts.find(c => c.id === inv.contractId);
          const apartment = apartments.find(a => a.id === contract?.apartmentId);
          return apartment?.buildingId === selectedBuilding;
        });

    const filteredExpenses = selectedBuilding === 'all'
      ? expenses
      : expenses.filter(exp => {
          if (exp.buildingId === selectedBuilding) return true;
          if (exp.apartmentId) {
            const apartment = apartments.find(a => a.id === exp.apartmentId);
            return apartment?.buildingId === selectedBuilding;
          }
          return exp.description.includes(buildings.find(b => b.id === selectedBuilding)?.name || '');
        });

    months.forEach(m => {
      const start = startOfMonth(parseISO(m.month + '-01'));
      const end = endOfMonth(start);

      const monthlyIncome = filteredInvoices
        .filter(inv => inv.status === 'paid' && isWithinInterval(parseISO(inv.dueDate), { start, end }))
        .reduce((sum, inv) => sum + inv.amount, 0);

      const monthlyExpenses = filteredExpenses
        .filter(exp => isWithinInterval(parseISO(exp.date), { start, end }))
        .reduce((sum, exp) => sum + exp.amount, 0);

      m.income = monthlyIncome;
      m.expenses = monthlyExpenses;
      m.profit = monthlyIncome - monthlyExpenses;
    });

    return months;
  }, [selectedBuilding, dateRange, invoices, expenses, contracts, apartments, buildings]);

  const ownerBalances = useMemo(() => {
    return owners.map(owner => {
      const ownerBuildings = buildings.filter(b => b.ownerId === owner.id);
      const buildingIds = ownerBuildings.map(b => b.id);
      
      const ownerInvoices = invoices.filter(inv => {
        const contract = contracts.find(c => c.id === inv.contractId);
        const apartment = apartments.find(a => a.id === contract?.apartmentId);
        return apartment && buildingIds.includes(apartment.buildingId);
      });

      const ownerExpenses = expenses.filter(exp => {
        if (exp.buildingId && buildingIds.includes(exp.buildingId)) return true;
        if (exp.apartmentId) {
          const apartment = apartments.find(a => a.id === exp.apartmentId);
          return apartment && buildingIds.includes(apartment.buildingId);
        }
        return false;
      });

      const totalIncome = ownerInvoices.filter(inv => inv.status === 'paid').reduce((sum, inv) => sum + inv.amount, 0);
      const totalExpenses = ownerExpenses.reduce((sum, exp) => sum + exp.amount, 0);
      const managementFees = totalIncome * (owner.managementFeePercentage / 100);
      const netBalance = totalIncome - totalExpenses - managementFees;

      return {
        owner,
        totalIncome,
        totalExpenses,
        managementFees,
        netBalance,
        buildingCount: ownerBuildings.length
      };
    });
  }, [owners, buildings, invoices, expenses, contracts, apartments]);

  const receivables = useMemo(() => {
    let filtered = invoices
      .filter(inv => inv.status !== 'paid')
      .filter(inv => receivablesStatusFilter === 'all' || inv.status === receivablesStatusFilter);

    if (selectedBuilding !== 'all') {
      filtered = filtered.filter(inv => {
        const contract = contracts.find(c => c.id === inv.contractId);
        const apartment = apartments.find(a => a.id === contract?.apartmentId);
        return apartment?.buildingId === selectedBuilding;
      });
    }

    return filtered
      .map(inv => {
        const contract = contracts.find(c => c.id === inv.contractId);
        const tenant = tenants.find(t => t.id === contract?.tenantId);
        const apartment = apartments.find(a => a.id === contract?.apartmentId);
        const building = buildings.find(b => b.id === apartment?.buildingId);

        return {
          invoice: inv,
          tenant,
          apartment,
          building
        };
      })
      .sort((a, b) => {
        const dateA = new Date(a.invoice.dueDate).getTime();
        const dateB = new Date(b.invoice.dueDate).getTime();
        return receivablesSortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      });
  }, [invoices, contracts, tenants, apartments, buildings, receivablesStatusFilter, receivablesSortOrder, selectedBuilding]);

  const buildingPerformance = useMemo(() => {
    return buildings.map(building => {
      const buildingApartments = apartments.filter(a => a.buildingId === building.id);
      const occupiedApartments = buildingApartments.filter(a => a.status === 'occupied').length;
      const availableApartments = buildingApartments.filter(a => a.status === 'available').length;
      const maintenanceApartments = buildingApartments.filter(a => a.status === 'maintenance').length;
      const occupancyRate = buildingApartments.length > 0 ? (occupiedApartments / buildingApartments.length) * 100 : 0;

      const buildingInvoices = invoices.filter(inv => {
        const contract = contracts.find(c => c.id === inv.contractId);
        const apartment = apartments.find(a => a.id === contract?.apartmentId);
        return apartment?.buildingId === building.id;
      });

      const totalRevenue = buildingInvoices
        .filter(inv => inv.status === 'paid')
        .reduce((sum, inv) => sum + inv.amount, 0);

      return {
        building,
        totalApartments: buildingApartments.length,
        occupiedApartments,
        availableApartments,
        maintenanceApartments,
        occupancyRate,
        totalRevenue
      };
    });
  }, [buildings, apartments, invoices, contracts]);

  const paymentLog = useMemo(() => {
    return invoices
      .filter(inv => inv.status === 'paid')
      .map(inv => {
        const contract = contracts.find(c => c.id === inv.contractId);
        const tenant = tenants.find(t => t.id === contract?.tenantId);
        const apartment = apartments.find(a => a.id === contract?.apartmentId);
        const building = buildings.find(b => b.id === apartment?.buildingId);

        return {
          invoice: inv,
          tenant,
          apartment,
          building
        };
      })
      .sort((a, b) => new Date(b.invoice.dueDate).getTime() - new Date(a.invoice.dueDate).getTime());
  }, [invoices, contracts, tenants, apartments, buildings]);

  const totalIncome = incomeData.reduce((sum, d) => sum + d.income, 0);
  const totalExpenses = incomeData.reduce((sum, d) => sum + d.expenses, 0);
  const totalProfit = totalIncome - totalExpenses;

  const handleExportCSV = () => {
    let headers: string[] = [];
    let rows: any[][] = [];
    let filename = 'report.csv';

    if (activeTab === 'income') {
      headers = ['الشهر', 'الإيرادات', 'المصروفات', 'صافي الربح'];
      rows = incomeData.map(d => [d.label, d.income, d.expenses, d.profit]);
      filename = `قائمة_الدخل_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    } else if (activeTab === 'owners') {
      headers = ['المالك', 'عدد العقارات', 'إجمالي التحصيل', 'إجمالي المصاريف', 'رسوم الإدارة', 'المبلغ المستحق'];
      rows = ownerBalances.map(ob => [
        ob.owner.name,
        ob.buildingCount,
        ob.totalIncome,
        ob.totalExpenses,
        ob.managementFees,
        ob.netBalance
      ]);
      filename = `أرصدة_الملاك_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    } else if (activeTab === 'receivables') {
      headers = ['تاريخ الاستحقاق', 'المستأجر', 'العقار', 'الشقة', 'المبلغ', 'الحالة'];
      rows = receivables.map(r => [
        formatDate(r.invoice.dueDate),
        r.tenant?.name || 'غير معروف',
        r.building?.name || 'غير معروف',
        r.apartment?.apartmentNumber || 'N/A',
        r.invoice.amount,
        r.invoice.status === 'overdue' ? 'متأخر' : 'لم يدفع'
      ]);
      filename = `المستحقات_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    } else if (activeTab === 'buildings') {
      headers = ['العقار', 'عدد الشقق', 'الشقق المؤجرة', 'الشقق الشاغرة', 'نسبة الإشغال', 'إجمالي الإيرادات'];
      rows = buildingPerformance.map(b => [
        b.building.name,
        b.totalApartments,
        b.occupiedApartments,
        b.availableApartments,
        b.occupancyRate.toFixed(1) + '%',
        b.totalRevenue
      ]);
      filename = `أداء_العقارات_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    } else if (activeTab === 'payments') {
      headers = ['التاريخ', 'المستأجر', 'العقار', 'الشقة', 'الوصف', 'المبلغ'];
      rows = paymentLog.map(p => [
        formatDate(p.invoice.dueDate),
        p.tenant?.name || 'غير معروف',
        p.building?.name || 'غير معروف',
        p.apartment?.apartmentNumber || 'N/A',
        p.invoice.description,
        p.invoice.amount
      ]);
      filename = `سجل_المدفوعات_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    }

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([`\ufeff${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-2xl font-bold text-slate-800">التقارير المالية</h2>
        
        <div className="flex flex-wrap items-center gap-3">
          <button 
            onClick={handleExportCSV}
            className="flex items-center px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm font-bold hover:bg-emerald-100 shadow-sm transition-colors"
          >
            <Download className="w-4 h-4 ml-2" />
            تصدير CSV
          </button>

          <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm">
            <Building2 className="w-4 h-4 ml-2 text-slate-400" />
            <select 
              value={selectedBuilding}
              onChange={(e) => setSelectedBuilding(e.target.value)}
              className="text-sm font-medium text-slate-700 focus:outline-none bg-transparent"
            >
              <option value="all">كل العقارات</option>
              {buildings.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm">
            <Calendar className="w-4 h-4 ml-2 text-slate-400" />
            <select 
              value={dateRange}
              onChange={(e) => setDateRange(Number(e.target.value))}
              className="text-sm font-medium text-slate-700 focus:outline-none bg-transparent"
            >
              <option value={3}>آخر 3 أشهر</option>
              <option value={6}>آخر 6 أشهر</option>
              <option value={12}>آخر سنة</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto bg-white p-1 rounded-xl border border-slate-200 shadow-sm gap-1 no-scrollbar">
        <button
          onClick={() => setActiveTab('income')}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap",
            activeTab === 'income' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <BarChart className="w-4 h-4" />
          قائمة الدخل
        </button>
        <button
          onClick={() => setActiveTab('owners')}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap",
            activeTab === 'owners' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Users className="w-4 h-4" />
          أرصدة الملاك
        </button>
        <button
          onClick={() => setActiveTab('receivables')}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap",
            activeTab === 'receivables' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Receipt className="w-4 h-4" />
          المستحقات
        </button>
        <button
          onClick={() => setActiveTab('buildings')}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap",
            activeTab === 'buildings' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Building2 className="w-4 h-4" />
          أداء العقارات
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap",
            activeTab === 'payments' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Receipt className="w-4 h-4" />
          سجل المدفوعات
        </button>
      </div>

      {activeTab === 'income' && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center">
                  <TrendingUp className="w-6 h-6 text-emerald-600" />
                </div>
              </div>
              <p className="text-sm text-slate-500 mb-1">إجمالي الإيرادات</p>
              <h3 className="text-2xl font-bold text-slate-900">{formatCurrency(totalIncome)}</h3>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-red-50 rounded-xl flex items-center justify-center">
                  <TrendingDown className="w-6 h-6 text-red-600" />
                </div>
              </div>
              <p className="text-sm text-slate-500 mb-1">إجمالي المصروفات</p>
              <h3 className="text-2xl font-bold text-slate-900">{formatCurrency(totalExpenses)}</h3>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center">
                  <DollarSign className="w-6 h-6 text-blue-600" />
                </div>
              </div>
              <p className="text-sm text-slate-500 mb-1">صافي الربح</p>
              <h3 className="text-2xl font-bold text-slate-900">{formatCurrency(totalProfit)}</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="text-lg font-bold text-slate-800 mb-6">مقارنة الإيرادات والمصروفات</h3>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={incomeData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis 
                      dataKey="label" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      tickFormatter={(value) => `${value / 1000}k`}
                    />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      formatter={(value: number) => [formatCurrency(value), '']}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px' }} />
                    <Bar dataKey="income" name="الإيرادات" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
                    <Bar dataKey="expenses" name="المصروفات" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="text-lg font-bold text-slate-800 mb-6">صافي الربح الشهري</h3>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={incomeData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis 
                      dataKey="label" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      tickFormatter={(value) => `${value / 1000}k`}
                    />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      formatter={(value: number) => [formatCurrency(value), 'صافي الربح']}
                    />
                    <Area type="monotone" dataKey="profit" fill="#3b82f6" stroke="#3b82f6" fillOpacity={0.1} strokeWidth={2} />
                    <Line type="monotone" dataKey="profit" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">تفاصيل قائمة الدخل</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-bold">الشهر</th>
                    <th className="px-6 py-4 font-bold">الإيرادات</th>
                    <th className="px-6 py-4 font-bold">المصروفات</th>
                    <th className="px-6 py-4 font-bold">صافي الربح</th>
                    <th className="px-6 py-4 font-bold">نسبة الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incomeData.map((row, idx) => {
                    const margin = row.income > 0 ? (row.profit / row.income) * 100 : 0;
                    return (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 text-sm font-bold text-slate-700">{row.label}</td>
                        <td className="px-6 py-4 text-sm text-emerald-600 font-medium">{formatCurrency(row.income)}</td>
                        <td className="px-6 py-4 text-sm text-red-600 font-medium">{formatCurrency(row.expenses)}</td>
                        <td className="px-6 py-4 text-sm font-bold text-slate-900">{formatCurrency(row.profit)}</td>
                        <td className="px-6 py-4">
                          <span className={cn(
                            "px-2 py-1 rounded-full text-[10px] font-bold",
                            margin >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                          )}>
                            {margin.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'owners' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">إجمالي أرصدة الملاك</p>
              <h4 className="text-xl font-bold text-slate-900">
                {formatCurrency(ownerBalances.reduce((sum, b) => sum + b.netBalance, 0))}
              </h4>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">رسوم الإدارة المتراكمة</p>
              <h4 className="text-xl font-bold text-blue-600">
                {formatCurrency(ownerBalances.reduce((sum, b) => sum + b.managementFees, 0))}
              </h4>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">عدد الملاك</p>
              <h4 className="text-xl font-bold text-slate-900">{owners.length}</h4>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">متوسط رسوم الإدارة</p>
              <h4 className="text-xl font-bold text-slate-900">
                {(owners.reduce((sum, o) => sum + o.managementFeePercentage, 0) / owners.length).toFixed(1)}%
              </h4>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">أرصدة كبار الملاك</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-bold">المالك</th>
                    <th className="px-6 py-4 font-bold">العقارات</th>
                    <th className="px-6 py-4 font-bold">إجمالي التحصيل</th>
                    <th className="px-6 py-4 font-bold">المصاريف</th>
                    <th className="px-6 py-4 font-bold">رسوم الإدارة</th>
                    <th className="px-6 py-4 font-bold">المبلغ المستحق</th>
                    <th className="px-6 py-4 font-bold">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ownerBalances.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center text-slate-500 font-bold">
                            {item.owner.name.charAt(0)}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-800">{item.owner.name}</p>
                            <p className="text-[10px] text-slate-400">{item.owner.phone}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">{item.buildingCount} عقارات</td>
                      <td className="px-6 py-4 text-sm text-emerald-600 font-bold">{formatCurrency(item.totalIncome)}</td>
                      <td className="px-6 py-4 text-sm text-red-600">{formatCurrency(item.totalExpenses)}</td>
                      <td className="px-6 py-4 text-sm text-blue-600">
                        {formatCurrency(item.managementFees)}
                        <span className="text-[10px] text-slate-400 mr-1">({item.owner.managementFeePercentage}%)</span>
                      </td>
                      <td className="px-6 py-4 text-sm font-bold text-slate-900 bg-slate-50/50">{formatCurrency(item.netBalance)}</td>
                      <td className="px-6 py-4 text-left">
                        <button className="text-blue-600 hover:text-blue-800 text-xs font-bold">كشف حساب</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'receivables' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-red-50 p-6 rounded-2xl border border-red-100">
              <p className="text-sm text-red-600 font-bold mb-1">إجمالي المتأخرات</p>
              <h3 className="text-2xl font-bold text-red-700">
                {formatCurrency(receivables.filter(r => r.invoice.status === 'overdue').reduce((sum, r) => sum + r.invoice.amount, 0))}
              </h3>
            </div>
            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100">
              <p className="text-sm text-amber-600 font-bold mb-1">فواتير قيد الاستحقاق</p>
              <h3 className="text-2xl font-bold text-amber-700">
                {formatCurrency(receivables.filter(r => r.invoice.status === 'unpaid').reduce((sum, r) => sum + r.invoice.amount, 0))}
              </h3>
            </div>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
              <p className="text-sm text-slate-600 font-bold mb-1">عدد الفواتير غير المدفوعة</p>
              <h3 className="text-2xl font-bold text-slate-800">{receivables.length} فواتير</h3>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h3 className="text-lg font-bold text-slate-800">قائمة المستحقات المتأخرة</h3>
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <select 
                  value={receivablesStatusFilter}
                  onChange={(e) => setReceivablesStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">كل الحالات</option>
                  <option value="unpaid">لم يدفع</option>
                  <option value="overdue">متأخر</option>
                </select>

                <button
                  onClick={() => setReceivablesSortOrder(receivablesSortOrder === 'asc' ? 'desc' : 'asc')}
                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{receivablesSortOrder === 'asc' ? 'الأقدم أولاً' : 'الأحدث أولاً'}</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-bold">تاريخ الاستحقاق</th>
                    <th className="px-6 py-4 font-bold">المستأجر</th>
                    <th className="px-6 py-4 font-bold">العقار / الشقة</th>
                    <th className="px-6 py-4 font-bold">المبلغ</th>
                    <th className="px-6 py-4 font-bold">الحالة</th>
                    <th className="px-6 py-4 font-bold">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receivables.map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-600">{formatDate(r.invoice.dueDate)}</td>
                      <td className="px-6 py-4 text-sm font-bold text-slate-800">{r.tenant?.name || 'غير معروف'}</td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {r.building?.name} / {r.apartment?.apartmentNumber}
                      </td>
                      <td className="px-6 py-4 text-sm font-bold text-red-600">{formatCurrency(r.invoice.amount)}</td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "px-2 py-1 rounded-full text-[10px] font-bold",
                          r.invoice.status === 'overdue' ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                        )}>
                          {r.invoice.status === 'overdue' ? 'متأخر' : 'لم يدفع'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-left">
                        <button className="text-blue-600 hover:text-blue-800 text-xs font-bold ml-3">إرسال تذكير</button>
                        <button className="text-emerald-600 hover:text-emerald-800 text-xs font-bold">تحصيل</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'buildings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">متوسط الإشغال</p>
              <h4 className="text-xl font-bold text-slate-900">
                {(buildingPerformance.reduce((sum, b) => sum + b.occupancyRate, 0) / buildingPerformance.length).toFixed(1)}%
              </h4>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">إجمالي الشقق</p>
              <h4 className="text-xl font-bold text-slate-900">{apartments.length}</h4>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">الشقق المؤجرة</p>
              <h4 className="text-xl font-bold text-emerald-600">{apartments.filter(a => a.status === 'occupied').length}</h4>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 mb-1 uppercase tracking-wider">إجمالي الإيرادات</p>
              <h4 className="text-xl font-bold text-blue-600">{formatCurrency(buildingPerformance.reduce((sum, b) => sum + b.totalRevenue, 0))}</h4>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">مؤشرات أداء العقارات</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-bold">العقار</th>
                    <th className="px-6 py-4 font-bold">إجمالي الشقق</th>
                    <th className="px-6 py-4 font-bold">مؤجرة / شاغرة</th>
                    <th className="px-6 py-4 font-bold">نسبة الإشغال</th>
                    <th className="px-6 py-4 font-bold">إجمالي التحصيل</th>
                    <th className="px-6 py-4 font-bold">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {buildingPerformance.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="text-sm font-bold text-slate-800">{item.building.name}</p>
                        <p className="text-[10px] text-slate-400">{item.building.address}</p>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">{item.totalApartments} وحدة</td>
                      <td className="px-6 py-4 text-sm font-bold text-slate-700">
                        <span className="text-emerald-600">{item.occupiedApartments}</span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span className="text-amber-600">{item.availableApartments}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden min-w-[60px]">
                            <div 
                              className="h-full bg-blue-500 rounded-full" 
                              style={{ width: `${item.occupancyRate}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-600">{item.occupancyRate.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm font-bold text-emerald-600">{formatCurrency(item.totalRevenue)}</td>
                      <td className="px-6 py-4 text-left">
                        <button className="text-blue-600 hover:text-blue-800 text-xs font-bold">تفاصيل المبنى</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">سجل المدفوعات المستلمة</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-bold">تاريخ الدفع</th>
                    <th className="px-6 py-4 font-bold">المستأجر</th>
                    <th className="px-6 py-4 font-bold">العقار / الشقة</th>
                    <th className="px-6 py-4 font-bold">الوصف</th>
                    <th className="px-6 py-4 font-bold">المبلغ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentLog.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-600">{formatDate(p.invoice.dueDate)}</td>
                      <td className="px-6 py-4 text-sm font-bold text-slate-800">{p.tenant?.name || 'غير معروف'}</td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {p.building?.name} / {p.apartment?.apartmentNumber}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">{p.invoice.description}</td>
                      <td className="px-6 py-4 text-sm font-bold text-emerald-600">{formatCurrency(p.invoice.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
