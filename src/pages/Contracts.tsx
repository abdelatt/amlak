import { useState, FormEvent } from 'react';
import { useApp } from '../AppContext';
import { formatCurrency, cn, formatDate } from '../lib/utils';
import { handlePrint } from '../lib/pdfService';
import { Contract } from '../types';
import { Search, Filter, Calendar, User, Building2, AlertCircle, CheckCircle2, XCircle, Plus, X, FileText, DollarSign, Download, Printer, Clock, ArrowLeftRight, UserPlus } from 'lucide-react';

export default function Contracts() {
  const { contracts: allContracts, setContracts: setAllContracts, tenants, setTenants, apartments, setApartments, buildings, invoices, setInvoices, setError } = useApp();
  const [filter, setFilter] = useState<'all' | 'active' | 'expired' | 'terminated'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [startDateFrom, setStartDateFrom] = useState('');
  const [startDateTo, setStartDateTo] = useState('');
  const [endDateFrom, setEndDateFrom] = useState('');
  const [endDateTo, setEndDateTo] = useState('');
  const [paymentFrequencyFilter, setPaymentFrequencyFilter] = useState<string>('all');
  const [tenantFilter, setTenantFilter] = useState<string>('all');
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [isAddContractModalOpen, setIsAddContractModalOpen] = useState(false);
  const [selectedContract, setSelectedContract] = useState<any>(null);
  const [modalTab, setModalTab] = useState<'details' | 'tenant' | 'payments'>('details');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState<string | null>(null); // 'renew' | 'terminate' | 'download' | 'transfer'
  const [confirmAction, setConfirmAction] = useState<{ type: 'renew' | 'terminate', id: string } | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferApartmentId, setTransferApartmentId] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // New Tenant Modal State
  const [isNewTenantModalOpen, setIsNewTenantModalOpen] = useState(false);
  const [newTenantForm, setNewTenantForm] = useState({
    name: '',
    idNumber: '',
    phone: '',
    email: ''
  });

  const [contractForm, setContractForm] = useState({
    tenantId: '',
    buildingId: '',
    apartmentId: '',
    startDate: '',
    endDate: '',
    annualRent: '',
    deposit: '',
    paymentFrequency: 'monthly' as any
  });

  const getContractDetails = (contract: any) => {
    const tenant = tenants.find(t => t.id === contract.tenantId);
    const apartment = apartments.find(a => a.id === contract.apartmentId);
    const building = buildings.find(b => b.id === apartment?.buildingId);
    return { tenant, apartment, building };
  };

  const filteredContracts = allContracts.filter(c => {
    const { tenant } = getContractDetails(c);
    const matchesFilter = filter === 'all' || c.status === filter;
    const matchesSearch = !searchTerm || 
      tenant?.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      c.id.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStartDateFrom = !startDateFrom || c.startDate >= startDateFrom;
    const matchesStartDateTo = !startDateTo || c.startDate <= startDateTo;
    const matchesEndDateFrom = !endDateFrom || c.endDate >= endDateFrom;
    const matchesEndDateTo = !endDateTo || c.endDate <= endDateTo;
    const matchesFrequency = paymentFrequencyFilter === 'all' || c.paymentFrequency === paymentFrequencyFilter;
    const matchesTenant = tenantFilter === 'all' || c.tenantId === tenantFilter;

    return matchesFilter && matchesSearch && matchesStartDateFrom && matchesStartDateTo && matchesEndDateFrom && matchesEndDateTo && matchesFrequency && matchesTenant;
  });

  const sortedFilteredContracts = [...filteredContracts].sort((a, b) => {
    if (!sortConfig) return 0;
    const { key, direction } = sortConfig;
    
    let aValue: any;
    let bValue: any;

    if (key === 'tenantName') {
      aValue = tenants.find(t => t.id === a.tenantId)?.name || '';
      bValue = tenants.find(t => t.id === b.tenantId)?.name || '';
    } else if (key === 'apartmentNumber') {
      aValue = apartments.find(ap => ap.id === a.apartmentId)?.apartmentNumber || '';
      bValue = apartments.find(ap => ap.id === b.apartmentId)?.apartmentNumber || '';
    } else {
      aValue = (a as any)[key];
      bValue = (b as any)[key];
    }

    if (aValue < bValue) return direction === 'asc' ? -1 : 1;
    if (aValue > bValue) return direction === 'asc' ? 1 : -1;
    return 0;
  });

  const handleAddContract = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!contractForm.tenantId) throw new Error('يرجى اختيار المستأجر');
      if (!contractForm.apartmentId) throw new Error('يرجى اختيار الشقة');
      if (!contractForm.startDate) throw new Error('يرجى تحديد تاريخ البدء');
      if (!contractForm.endDate) throw new Error('يرجى تحديد تاريخ الانتهاء');
      
      const start = new Date(contractForm.startDate);
      const end = new Date(contractForm.endDate);
      
      if (end <= start) {
        throw new Error('تاريخ انتهاء العقد يجب أن يكون بعد تاريخ البدء');
      }
      
      const rent = parseInt(contractForm.annualRent);
      if (isNaN(rent) || rent <= 0) throw new Error('الإيجار السنوي يجب أن يكون أكبر من صفر');

      const deposit = parseInt(contractForm.deposit) || 0;

      const newContract: Contract = {
        id: `cnt-${Date.now()}`,
        tenantId: contractForm.tenantId,
        apartmentId: contractForm.apartmentId,
        startDate: contractForm.startDate,
        endDate: contractForm.endDate,
        annualRent: rent,
        deposit: deposit,
        status: 'active' as const,
        paymentFrequency: contractForm.paymentFrequency,
        renewalReminderDays: 30
      };

      // Generate initial invoices
      const frequency = newContract.paymentFrequency;
      
      const newInvoices = [...invoices];
      let incrementMonths = 1;
      let amount = rent / 12;

      if (frequency === 'quarterly') { incrementMonths = 3; amount = rent / 4; }
      else if (frequency === 'semi-annually') { incrementMonths = 6; amount = rent / 2; }
      else if (frequency === 'annually') { incrementMonths = 12; amount = rent; }

      let currentDueDate = new Date(start);
      let count = 0;
      while (currentDueDate < end && count < 60) { // Safety cap
        newInvoices.push({
          id: `inv-${Date.now()}-${count}`,
          contractId: newContract.id,
          amount: Math.round(amount),
          dueDate: currentDueDate.toISOString().split('T')[0],
          status: 'unpaid',
          category: 'rent',
          description: `إيجار فترة تبدأ من ${currentDueDate.toISOString().split('T')[0]}`
        });
        currentDueDate.setMonth(currentDueDate.getMonth() + incrementMonths);
        count++;
      }

      if (deposit > 0) {
        newInvoices.push({
          id: `inv-dep-${Date.now()}`,
          contractId: newContract.id,
          amount: deposit,
          dueDate: newContract.startDate,
          status: 'unpaid',
          category: 'deposit',
          description: 'مبلغ التأمين'
        });
      }

      await setAllContracts([newContract, ...allContracts]);
      await setInvoices(newInvoices);

      // Update apartment status to occupied and link the tenant
      const updatedApartments = apartments.map(a => 
        a.id === contractForm.apartmentId 
          ? { ...a, status: 'occupied' as const, tenantId: contractForm.tenantId } 
          : a
      );
      await setApartments(updatedApartments);

      setIsAddContractModalOpen(false);
      setSuccessMessage('تم إنشاء العقد وتحديث حالة الوحدة بنجاح');
      setTimeout(() => setSuccessMessage(null), 3000);
      setContractForm({ tenantId: '', buildingId: '', apartmentId: '', startDate: '', endDate: '', annualRent: '', deposit: '', paymentFrequency: 'monthly' });
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إضافة العقد');
    }
  };

  const handleQuickAddTenant = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!newTenantForm.name || !newTenantForm.idNumber || !newTenantForm.phone) {
        throw new Error('يرجى ملء البيانات الأساسية للمستأجر');
      }

      const tenantId = `tnt-${Date.now()}`;
      const newTenant = {
        id: tenantId,
        ...newTenantForm,
        joinDate: new Date().toISOString().split('T')[0],
        status: 'active' as const
      };
      
      // Update tenants state
      await setTenants([...tenants, newTenant]);
      
      // Auto-select the newly created tenant in the contract form
      setContractForm(prev => ({ ...prev, tenantId }));
      
      setIsNewTenantModalOpen(false);
      setSuccessMessage('تم إضافة الساكن بنجاح واختياره للعقد');
      setTimeout(() => setSuccessMessage(null), 3000);
      setNewTenantForm({ name: '', idNumber: '', phone: '', email: '' });
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDownload = (contractId: string) => {
    try {
      setIsActionLoading('download');
      setSuccessMessage('جاري تحضير ملف العقد للتحميل...');
      
      const contract = allContracts.find(c => c.id === contractId);
      const tenant = tenants.find(t => t.id === contract?.tenantId);
      const apartment = apartments.find(a => a.id === contract?.apartmentId);
      
      const content = `
نظام إدارة الأملاك - عقد إيجار
-----------------------------
رقم العقد: ${contractId}
اسم المستأجر: ${tenant?.name || 'غير معروف'}
رقم الهوية: ${tenant?.idNumber || 'غير معروف'}
رقم الجوال: ${tenant?.phone || 'غير معروف'}

تفاصيل الوحدة:
الشقة رقم: ${apartment?.apartmentNumber}
قيمة الإيجار السنوي: ${formatCurrency(contract?.annualRent || 0)}

مدة العقد:
تاريخ البدء: ${formatDate(contract?.startDate || '')}
تاريخ الانتهاء: ${formatDate(contract?.endDate || '')}
-----------------------------
تم التحميل بآمان من نظام إدارة الأملاك
      `;
      
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `عقد-${tenant?.name || contractId}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setTimeout(() => {
        setSuccessMessage(null);
        setIsActionLoading(null);
      }, 2000);
    } catch (err) {
      setError('فشل تحميل الملف');
      setIsActionLoading(null);
    }
  };

  const handleTerminate = async (contractId: string) => {
    try {
      setIsActionLoading('terminate');
      const contract = allContracts.find(c => c.id === contractId);
      if (!contract) throw new Error('العقد غير موجود');

      const updatedContracts = allContracts.map(c => 
        c.id === contractId ? { ...c, status: 'terminated' as const } : c
      );
      await setAllContracts(updatedContracts);

      const updatedApartments = apartments.map(a => 
        a.id === contract.apartmentId ? { ...a, status: 'available' as const, tenantId: undefined } : a
      );
      await setApartments(updatedApartments);

      setSelectedContract(null);
      setConfirmAction(null);
      setSuccessMessage('تم إنهاء العقد وإخلاء الوحدة بنجاح');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إنهاء العقد');
    } finally {
      setIsActionLoading(null);
    }
  };

  const handleRenew = async (contractId: string) => {
    try {
      setIsActionLoading('renew');
      const contract = allContracts.find(c => c.id === contractId);
      if (!contract) throw new Error('العقد غير موجود');

      const currentEnd = new Date(contract.endDate);
      if (isNaN(currentEnd.getTime())) throw new Error('تاريخ انتهاء العقد الحالي غير صحيح');

      const newEnd = new Date(currentEnd.setFullYear(currentEnd.getFullYear() + 1));
      const newEndDateStr = newEnd.toISOString().split('T')[0];

      const updatedContracts = allContracts.map(c => 
        c.id === contractId ? { ...c, endDate: newEndDateStr, status: 'active' as const } : c
      );
      
      await setAllContracts(updatedContracts);
      setSuccessMessage('تم تجديد العقد لمدة عام بنجاح');
      setSelectedContract(null); // Close modal after renewal for clarity
      setConfirmAction(null);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء تجديد العقد');
    } finally {
      setIsActionLoading(null);
    }
  };

  const handleMarkAsPaid = async (invoiceId: string) => {
    try {
      const updatedInvoices = invoices.map(inv => 
        inv.id === invoiceId ? { ...inv, status: 'paid' as const } : inv
      );
      await setInvoices(updatedInvoices);
      setSuccessMessage('تم تحديث حالة الفاتورة إلى مدفوعة بنجاح');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء تحديث الفاتورة');
    }
  };

  const handleTransferApartment = async () => {
    try {
      if (!transferApartmentId) throw new Error('يرجى اختيار الشقة الجديدة');
      setIsActionLoading('transfer');

      const contract = allContracts.find(c => c.id === selectedContract.id);
      if (!contract) throw new Error('العقد غير موجود');

      const oldApartmentId = contract.apartmentId;
      const newApartmentId = transferApartmentId;

      // 1. Update Contract
      const updatedContracts = allContracts.map(c => 
        c.id === selectedContract.id ? { ...c, apartmentId: newApartmentId } : c
      );
      await setAllContracts(updatedContracts);

      // 2. Update Apartments
      const updatedApartments = apartments.map(a => {
        if (a.id === oldApartmentId) {
          return { ...a, status: 'available' as const, tenantId: undefined };
        }
        if (a.id === newApartmentId) {
          return { ...a, status: 'occupied' as const, tenantId: contract.tenantId };
        }
        return a;
      });
      await setApartments(updatedApartments);

      setIsTransferModalOpen(false);
      setTransferApartmentId('');
      setSelectedContract(null);
      setSuccessMessage('تم نقل الساكن إلى الشقة الجديدة بنجاح');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء نقل الساكن');
    } finally {
      setIsActionLoading(null);
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3 h-3 ml-1" />
            نشط
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <XCircle className="w-3 h-3 ml-1" />
            منتهي
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <Clock className="w-3 h-3 ml-1" />
            قيد الانتظار
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-2xl font-bold text-slate-800">عقود الإيجار</h2>
        <button 
          onClick={() => setIsAddContractModalOpen(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center shadow-sm"
        >
          <Plus className="w-4 h-4 ml-2" />
          إنشاء عقد جديد
        </button>
      </div>

      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <p className="text-sm font-bold">{successMessage}</p>
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center">
          <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center ml-3">
            <CheckCircle2 className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">عقود نشطة</p>
            <p className="text-xl font-bold text-slate-900">{allContracts.filter(c => c.status === 'active').length}</p>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center">
          <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center ml-3">
            <AlertCircle className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">عقود منتهية</p>
            <p className="text-xl font-bold text-slate-900">{allContracts.filter(c => c.status === 'expired').length}</p>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center">
          <div className="w-10 h-10 bg-amber-50 rounded-lg flex items-center justify-center ml-3">
            <Calendar className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">تجديدات قريبة</p>
            <p className="text-xl font-bold text-slate-900">2</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row justify-between items-center gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-2 w-full lg:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="ابحث باسم الساكن أو رقم العقد..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-4 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                />
              </div>
              <div className="relative w-full sm:w-48">
                <User className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  value={tenantFilter}
                  onChange={(e) => setTenantFilter(e.target.value)}
                  className="w-full pl-4 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all appearance-none font-medium"
                >
                  <option value="all">كل المستأجرين</option>
                  {tenants.map(tenant => (
                    <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
                  ))}
                </select>
              </div>
              <button 
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 border rounded-lg text-sm font-bold transition-all w-full sm:w-auto justify-center",
                  showAdvancedFilters ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                )}
              >
                <Filter className="w-4 h-4" />
                {showAdvancedFilters ? 'إخفاء الفلترة المتقدمة' : 'فلترة متقدمة'}
              </button>
            </div>
            
            <div className="flex items-center space-x-3 space-x-reverse overflow-x-auto w-full lg:w-auto pb-2 lg:pb-0">
              {(['all', 'active', 'expired', 'terminated'] as const).map(s => {
                const count = s === 'all' 
                  ? allContracts.length 
                  : allContracts.filter(c => c.status === s).length;
                
                return (
                  <button
                    key={s}
                    onClick={() => setFilter(s)}
                    className={cn(
                      "px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap border-2",
                      filter === s 
                        ? "bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-100" 
                        : "bg-white text-slate-600 border-slate-100 hover:border-slate-300 hover:bg-slate-50"
                    )}
                  >
                    {s === 'all' && <FileText className="w-4 h-4" />}
                    {s === 'active' && <CheckCircle2 className="w-4 h-4" />}
                    {s === 'expired' && <AlertCircle className="w-4 h-4" />}
                    {s === 'terminated' && <XCircle className="w-4 h-4" />}
                    <span>{s === 'all' ? 'الكل' : s === 'active' ? 'نشطة' : s === 'expired' ? 'منتهية' : 'ملغاة'}</span>
                    <span className={cn(
                      "text-[10px] px-2 py-0.5 rounded-lg",
                      filter === s ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    )}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-slate-100 animate-in slide-in-from-top-2 duration-300">
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-700 flex items-center">
                  <Calendar className="w-4 h-4 ml-2 text-blue-500" />
                  نطاق تاريخ البدء
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input 
                      type="date"
                      value={startDateFrom}
                      onChange={(e) => setStartDateFrom(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                    <span className="absolute -top-2 right-2 px-1 bg-white text-[8px] font-bold text-slate-400">من</span>
                  </div>
                  <div className="relative">
                    <input 
                      type="date"
                      value={startDateTo}
                      onChange={(e) => setStartDateTo(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                    <span className="absolute -top-2 right-2 px-1 bg-white text-[8px] font-bold text-slate-400">إلى</span>
                  </div>
                </div>
              </div>
              
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-700 flex items-center">
                  <Calendar className="w-4 h-4 ml-2 text-red-500" />
                  نطاق تاريخ الانتهاء
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input 
                      type="date"
                      value={endDateFrom}
                      onChange={(e) => setEndDateFrom(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                    <span className="absolute -top-2 right-2 px-1 bg-white text-[8px] font-bold text-slate-400">من</span>
                  </div>
                  <div className="relative">
                    <input 
                      type="date"
                      value={endDateTo}
                      onChange={(e) => setEndDateTo(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                    <span className="absolute -top-2 right-2 px-1 bg-white text-[8px] font-bold text-slate-400">إلى</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-700 flex items-center">
                  <Clock className="w-4 h-4 ml-2 text-emerald-500" />
                  دورية الدفع
                </label>
                <div className="flex gap-2">
                  <select 
                    value={paymentFrequencyFilter}
                    onChange={(e) => setPaymentFrequencyFilter(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  >
                    <option value="all">كل الدوريات</option>
                    <option value="monthly">شهري</option>
                    <option value="quarterly">ربع سنوي</option>
                    <option value="semi-annually">نصف سنوي</option>
                    <option value="annually">سنوي</option>
                  </select>
                  {(startDateFrom || startDateTo || endDateFrom || endDateTo || paymentFrequencyFilter !== 'all' || tenantFilter !== 'all') && (
                    <button 
                      onClick={() => {
                        setStartDateFrom('');
                        setStartDateTo('');
                        setEndDateFrom('');
                        setEndDateTo('');
                        setPaymentFrequencyFilter('all');
                        setTenantFilter('all');
                      }}
                      className="px-3 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg font-bold text-[10px] transition-colors border border-red-100 flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      مسح
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Grid View */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-6">
          {filteredContracts.map(contract => {
            const { tenant, apartment, building } = getContractDetails(contract);
            return (
              <div key={contract.id} 
                onClick={() => setSelectedContract(contract)}
                className="border border-slate-200 rounded-xl p-5 hover:shadow-md transition-shadow relative overflow-hidden cursor-pointer group"
              >
                <div className={cn(
                  "absolute top-0 left-0 w-1.5 h-full",
                  contract.status === 'active' ? "bg-emerald-500" : 
                  contract.status === 'expired' ? "bg-red-500" : "bg-slate-400"
                )}></div>
                
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">رقم العقد #{contract.id.toUpperCase()}</span>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">{tenant?.name}</h3>
                  </div>
                  <span className={cn(
                    "px-2 py-1 rounded text-[10px] font-bold uppercase",
                    contract.status === 'active' ? "bg-emerald-100 text-emerald-700" : 
                    contract.status === 'expired' ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-700"
                  )}>
                    {contract.status === 'active' ? 'نشط' : contract.status === 'expired' ? 'منتهي' : 'ملغى'}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center text-sm text-slate-600">
                    <Building2 className="w-4 h-4 ml-2 text-slate-400" />
                    {building?.name} - شقة {apartment?.apartmentNumber}
                  </div>
                  <div className="flex items-center text-sm text-slate-600">
                    <Calendar className="w-4 h-4 ml-2 text-slate-400" />
                    {formatDate(contract.startDate)} إلى {formatDate(contract.endDate)}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center text-sm font-bold text-blue-600">
                      الإيجار السنوي: {formatCurrency(contract.annualRent)}
                    </div>
                    <div className="flex items-center text-[10px] text-slate-500 font-medium">
                      الإيجار الشهري: {formatCurrency(contract.annualRent / 12)}
                    </div>
                    <div className="flex items-center text-[10px] text-slate-500 font-medium whitespace-nowrap overflow-hidden text-ellipsis">
                      القسط ({
                        contract.paymentFrequency === 'monthly' ? 'شهري' :
                        contract.paymentFrequency === 'quarterly' ? 'ربع سنوي' :
                        contract.paymentFrequency === 'semi-annually' ? 'نصف سنوي' : 'سنوي'
                      }): {formatCurrency(
                        contract.paymentFrequency === 'monthly' ? contract.annualRent / 12 :
                        contract.paymentFrequency === 'quarterly' ? contract.annualRent / 4 :
                        contract.paymentFrequency === 'semi-annually' ? contract.annualRent / 2 : contract.annualRent
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between items-center">
                  <div className="text-xs text-slate-500">
                    تنبيه التجديد: {contract.renewalReminderDays || 0} يوم
                  </div>
                  <button 
                    onClick={() => setSelectedContract(contract)}
                    className="text-blue-600 hover:text-blue-800 text-sm font-bold"
                  >
                    التفاصيل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* New Section: Active Contracts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-lg font-bold text-slate-800">قائمة العقود</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
              <tr>
                <th 
                  className="px-6 py-4 font-bold cursor-pointer hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('tenantName')}
                >
                  اسم الساكن {sortConfig?.key === 'tenantName' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                </th>
                <th 
                  className="px-6 py-4 font-bold cursor-pointer hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('apartmentNumber')}
                >
                  رقم الشقة {sortConfig?.key === 'apartmentNumber' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                </th>
                <th 
                  className="px-6 py-4 font-bold cursor-pointer hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('startDate')}
                >
                  تاريخ البدء {sortConfig?.key === 'startDate' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                </th>
                <th 
                  className="px-6 py-4 font-bold cursor-pointer hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('endDate')}
                >
                  تاريخ الانتهاء {sortConfig?.key === 'endDate' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                </th>
                <th className="px-6 py-4 font-bold">الحالة</th>
                    <th 
                      className="px-6 py-4 font-bold cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort('annualRent')}
                    >
                      الإيجار السنوي {sortConfig?.key === 'annualRent' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                    </th>
                    <th className="px-6 py-4 font-bold">الإيجار الشهري</th>
                    <th className="px-6 py-4 font-bold">مبلغ القسط</th>
                    <th className="px-6 py-4 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedFilteredContracts.map((contract) => {
                    const { tenant, apartment } = getContractDetails(contract);
                    const installment = 
                      contract.paymentFrequency === 'monthly' ? contract.annualRent / 12 :
                      contract.paymentFrequency === 'quarterly' ? contract.annualRent / 4 :
                      contract.paymentFrequency === 'semi-annually' ? contract.annualRent / 2 : contract.annualRent;

                    return (
                      <tr 
                        key={contract.id} 
                        onClick={() => setSelectedContract(contract)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="px-6 py-4 text-sm font-bold text-slate-700">{tenant?.name}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{apartment?.apartmentNumber}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{formatDate(contract.startDate)}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{formatDate(contract.endDate)}</td>
                        <td className="px-6 py-4">
                          {getStatusBadge(contract.status)}
                        </td>
                        <td className="px-6 py-4 text-sm font-bold text-blue-600">{formatCurrency(contract.annualRent)}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{formatCurrency(contract.annualRent / 12)}</td>
                        <td className="px-6 py-4 text-sm font-bold text-slate-700">{formatCurrency(installment)}</td>
                        <td className="px-6 py-4 text-left">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedContract(contract);
                            }}
                            className="text-blue-600 hover:text-blue-800 font-bold text-xs"
                          >
                            التفاصيل
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
          </table>
        </div>
      </div>

      {/* Add Contract Modal */}
      {isAddContractModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إنشاء عقد إيجار جديد</h3>
              <button onClick={() => setIsAddContractModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddContract} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1">
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-sm font-bold text-slate-700">المستأجر</label>
                    <button 
                      type="button"
                      onClick={() => setIsNewTenantModalOpen(true)}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      إضافة ساكن جديد
                    </button>
                  </div>
                  <select 
                    required 
                    value={contractForm.tenantId}
                    onChange={(e) => setContractForm({...contractForm, tenantId: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">اختر المستأجر</option>
                    {tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">تصفية حسب العقار (اختياري)</label>
                  <select 
                    value={contractForm.buildingId || ''}
                    onChange={(e) => setContractForm({...contractForm, buildingId: e.target.value, apartmentId: ''})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">كل العقارات</option>
                    {buildings.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">الشقة</label>
                  <select 
                    required 
                    value={contractForm.apartmentId}
                    onChange={(e) => {
                      const aptId = e.target.value;
                      const apartment = apartments.find(a => a.id === aptId);
                      setContractForm({
                        ...contractForm, 
                        apartmentId: aptId,
                        annualRent: apartment?.price?.toString() || '',
                        deposit: (apartment?.price ? (apartment.price * 0.05) : '').toString() // 5% deposit default
                      });
                    }}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">اختر الشقة</option>
                    {apartments
                      .filter(a => a.status === 'available' && (!contractForm.buildingId || a.buildingId === contractForm.buildingId))
                      .map(a => (
                        <option key={a.id} value={a.id}>
                          {buildings.find(b => b.id === a.buildingId)?.name} - وحدة {a.apartmentNumber}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">تاريخ البدء</label>
                  <input 
                    type="date" 
                    required 
                    value={contractForm.startDate}
                    onChange={(e) => setContractForm({...contractForm, startDate: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">تاريخ الانتهاء</label>
                  <input 
                    type="date" 
                    required 
                    value={contractForm.endDate}
                    onChange={(e) => setContractForm({...contractForm, endDate: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">قيمة الإيجار السنوي</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      required 
                      value={contractForm.annualRent}
                      onChange={(e) => setContractForm({...contractForm, annualRent: e.target.value})}
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-xs">ريال</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">مبلغ التأمين</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      required 
                      value={contractForm.deposit}
                      onChange={(e) => setContractForm({...contractForm, deposit: e.target.value})}
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-xs">ريال</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">دورية الدفع</label>
                  <select 
                    required 
                    value={contractForm.paymentFrequency}
                    onChange={(e) => setContractForm({...contractForm, paymentFrequency: e.target.value as any})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="monthly">شهري</option>
                    <option value="quarterly">ربع سنوي</option>
                    <option value="semi-annually">نصف سنوي</option>
                    <option value="annually">سنوي</option>
                  </select>
                </div>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="submit" className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors">إنشاء العقد</button>
                <button type="button" onClick={() => setIsAddContractModalOpen(false)} className="flex-1 bg-white border border-slate-200 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-50 transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Apartment Modal */}
      {isTransferModalOpen && selectedContract && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">نقل الساكن لشقة أخرى</h3>
              <button onClick={() => setIsTransferModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                <p className="text-xs text-blue-600 mb-1">الساكن الحالي</p>
                <p className="font-bold text-blue-900">{tenants.find(t => t.id === selectedContract.tenantId)?.name}</p>
                <p className="text-xs text-blue-500 mt-1">الشقة الحالية: {apartments.find(a => a.id === selectedContract.apartmentId)?.apartmentNumber}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">اختر الشقة الجديدة</label>
                <select 
                  value={transferApartmentId}
                  onChange={(e) => setTransferApartmentId(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">اختر الشقة</option>
                  {apartments.filter(a => a.status === 'available').map(a => (
                    <option key={a.id} value={a.id}>
                      {buildings.find(b => b.id === a.buildingId)?.name} - شقة {a.apartmentNumber}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  onClick={handleTransferApartment}
                  disabled={!transferApartmentId || isActionLoading === 'transfer'}
                  className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {isActionLoading === 'transfer' ? 'جاري النقل...' : 'تأكيد النقل'}
                </button>
                <button 
                  onClick={() => setIsTransferModalOpen(false)} 
                  className="flex-1 bg-white border border-slate-200 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-50 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contract Details Modal */}
      {selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold text-slate-800">العقد #{selectedContract.id.toUpperCase()}</h3>
                    {getStatusBadge(selectedContract.status)}
                  </div>
                  <p className="text-xs text-slate-500 font-bold">{tenants.find(t => t.id === selectedContract.tenantId)?.name}</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setSelectedContract(null);
                  setModalTab('details');
                }} 
                className="p-2 hover:bg-white rounded-full transition-colors border border-transparent hover:border-slate-200"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-100 px-6 bg-white shrink-0">
              {(['details', 'tenant', 'payments'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setModalTab(tab)}
                  className={cn(
                    "px-6 py-4 text-sm font-bold transition-colors relative",
                    modalTab === tab ? "text-blue-600" : "text-slate-400 hover:text-slate-600"
                  )}
                >
                  {tab === 'details' ? 'تفاصيل العقد' : tab === 'tenant' ? 'بيانات الساكن' : 'سجل المدفوعات'}
                  {modalTab === tab && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 animate-in fade-in slide-in-from-bottom-1" />
                  )}
                </button>
              ))}
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-2">
                  {modalTab === 'details' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <p className="text-xs text-slate-500 mb-1 flex items-center">
                            <Building2 className="w-3 h-3 ml-1" /> العقار / الشقة
                          </p>
                          <p className="font-bold text-slate-900">
                            {buildings.find(b => b.id === apartments.find(a => a.id === selectedContract.apartmentId)?.buildingId)?.name} - 
                            شقة {apartments.find(a => a.id === selectedContract.apartmentId)?.apartmentNumber} (الدور {apartments.find(a => a.id === selectedContract.apartmentId)?.floorNumber})
                          </p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                          <p className="text-xs text-slate-500 mb-1 flex items-center">
                            <Calendar className="w-3 h-3 ml-1" /> مدة العقد
                          </p>
                          <p className="font-bold text-slate-900">{formatDate(selectedContract.startDate)} إلى {formatDate(selectedContract.endDate)}</p>
                        </div>
                        <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                          <p className="text-xs text-emerald-600 mb-1 flex items-center">
                            <DollarSign className="w-3 h-3 ml-1" /> الإيجار السنوي
                          </p>
                          <p className="text-lg font-bold text-emerald-900">{formatCurrency(selectedContract.annualRent)}</p>
                          <p className="text-[10px] text-emerald-600 mt-1 font-bold">الشهري: {formatCurrency(selectedContract.annualRent / 12)}</p>
                        </div>
                        <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                          <p className="text-xs text-blue-600 mb-1 flex items-center">
                            <Clock className="w-3 h-3 ml-1" /> دورية وقسط الدفع
                          </p>
                          <p className="font-bold text-blue-900">
                            {selectedContract.paymentFrequency === 'monthly' ? 'شهري' :
                             selectedContract.paymentFrequency === 'quarterly' ? 'ربع سنوي' :
                             selectedContract.paymentFrequency === 'semi-annually' ? 'نصف سنوي' : 'سنوي'}
                          </p>
                          <p className="text-[10px] text-blue-600 mt-1 font-bold">
                            المبلغ: {formatCurrency(
                              selectedContract.paymentFrequency === 'monthly' ? selectedContract.annualRent / 12 :
                              selectedContract.paymentFrequency === 'quarterly' ? selectedContract.annualRent / 4 :
                              selectedContract.paymentFrequency === 'semi-annually' ? selectedContract.annualRent / 2 : selectedContract.annualRent
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                        <h4 className="text-sm font-bold text-slate-800 mb-3">ملاحظات العقد</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          هذا العقد يخضع للأنظمة واللوائح المعمول بها. يتم دفع الإيجار في الموعد المحدد وفق دورية الدفع المختارة.
                          يجب على الساكن الالتزام بشروط الصيانة وحسن استخدام الوحدة.
                        </p>
                      </div>
                    </div>
                  )}

                  {modalTab === 'tenant' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
                      {(() => {
                        const tenant = tenants.find(t => t.id === selectedContract.tenantId);
                        return (
                          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center gap-3">
                              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center border-2 border-white shadow-sm">
                                <User className="w-6 h-6 text-blue-600" />
                              </div>
                              <div>
                                <h4 className="font-bold text-slate-900">{tenant?.name}</h4>
                                <p className="text-xs text-slate-500">رقم الساكن: {tenant?.id}</p>
                              </div>
                            </div>
                            <div className="p-4 grid grid-cols-2 gap-4">
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">رقم الهوية</p>
                                <p className="text-sm font-medium text-slate-900">{tenant?.idNumber}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">رقم الجوال</p>
                                <p className="text-sm font-medium text-slate-900">{tenant?.phone}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">البريد الإلكتروني</p>
                                <p className="text-sm font-medium text-slate-900">{tenant?.email || 'غير متوفر'}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {modalTab === 'payments' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-right text-sm">
                          <thead className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase">
                            <tr>
                              <th className="px-4 py-3">رقم الفاتورة</th>
                              <th className="px-4 py-3">التاريخ</th>
                              <th className="px-4 py-3">المبلغ</th>
                              <th className="px-4 py-3">الحالة</th>
                              <th className="px-4 py-3 text-left">إجراءات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {invoices.filter(i => i.contractId === selectedContract.id).length > 0 ? (
                              invoices.filter(i => i.contractId === selectedContract.id)
                                .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                                .map((invoice) => (
                                <tr key={invoice.id} className="hover:bg-slate-50 transition-colors">
                                  <td className="px-4 py-3 font-medium text-slate-700">#{invoice.id.toUpperCase()}</td>
                                  <td className="px-4 py-3 text-slate-600">{formatDate(invoice.dueDate)}</td>
                                  <td className="px-4 py-3 font-bold text-slate-900">{formatCurrency(invoice.amount)}</td>
                                  <td className="px-4 py-3">
                                    <span className={cn(
                                      "px-2 py-0.5 rounded-full text-[10px] font-bold",
                                      invoice.status === 'paid' ? "bg-emerald-100 text-emerald-700" : 
                                      invoice.status === 'overdue' ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                                    )}>
                                      {invoice.status === 'paid' ? 'مدفوع' : invoice.status === 'overdue' ? 'متأخر' : 'غير مدفوع'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    {invoice.status !== 'paid' && (
                                      <button 
                                        onClick={() => handleMarkAsPaid(invoice.id)}
                                        className="text-emerald-600 hover:text-emerald-700 font-bold text-[10px] flex items-center gap-1"
                                      >
                                        <CheckCircle2 className="w-3 h-3" />
                                        سداد
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={4} className="px-4 py-8 text-center text-slate-400 italic">
                                  لا توجد فواتير مرتبطة بهذا العقد حتى الآن
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sidebar Actions */}
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-700 font-sans uppercase tracking-widest flex items-center">
                      <Clock className="w-4 h-4 ml-2 text-slate-400" /> إجراءات العقد
                    </h4>
                    
                    {confirmAction ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3 animate-in fade-in slide-in-from-right-4 duration-300">
                        <p className="text-sm font-bold text-amber-800">
                          {confirmAction.type === 'renew' ? 'تجديد العقد لمدة سنة إضافية؟' : 'تأكيد إنهاء العقد وإخلاء الوحدة؟'}
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => confirmAction.type === 'renew' ? handleRenew(confirmAction.id) : handleTerminate(confirmAction.id)}
                            disabled={isActionLoading !== null}
                            className={cn(
                              "flex-1 py-2 rounded-lg text-white font-bold text-xs transition-opacity",
                              confirmAction.type === 'renew' ? "bg-emerald-600" : "bg-red-600",
                              isActionLoading && "opacity-50"
                            )}
                          >
                            {isActionLoading ? 'جاري التنفيذ...' : 'نعم، تأكيــد'}
                          </button>
                          <button
                            onClick={() => setConfirmAction(null)}
                            className="flex-1 py-2 bg-white border border-slate-200 rounded-lg text-slate-600 font-bold text-xs"
                          >
                            تراجع
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <button 
                          onClick={() => handleDownload(selectedContract.id)}
                          disabled={isActionLoading === 'download'}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors shadow-sm shadow-blue-200 disabled:opacity-50"
                        >
                          {isActionLoading === 'download' ? (
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                          تحميل العقد (PDF)
                        </button>
                        <button 
                          onClick={handlePrint}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 transition-colors"
                        >
                          <Printer className="w-4 h-4" /> طباعة العقد
                        </button>
                        
                        <div className="pt-2 border-t border-slate-100">
                          {selectedContract.status === 'active' && (
                            <button 
                              onClick={() => setIsTransferModalOpen(true)}
                              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-50 text-slate-700 rounded-xl font-bold hover:bg-slate-100 transition-colors mt-2"
                            >
                              <ArrowLeftRight className="w-4 h-4" /> نقل إلى شقة أخرى
                            </button>
                          )}
                          {(selectedContract.status === 'active' || selectedContract.status === 'expired') && (
                            <button 
                              onClick={() => setConfirmAction({ type: 'renew', id: selectedContract.id })}
                              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl font-bold hover:bg-emerald-100 transition-colors mt-2"
                            >
                              <Calendar className="w-4 h-4" /> تجديد العقد (سنة إضافية)
                            </button>
                          )}
                          {selectedContract.status !== 'terminated' && (
                            <button 
                              onClick={() => setConfirmAction({ type: 'terminate', id: selectedContract.id })}
                              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-red-50 text-red-600 rounded-xl font-bold hover:bg-red-100 transition-colors mt-4"
                            >
                              إنهاء العقد
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Tenant Modal */}
      {isNewTenantModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-blue-50/50">
              <h3 className="text-lg font-bold text-slate-800 flex items-center">
                <UserPlus className="w-5 h-5 ml-2 text-blue-600" />
                إضافة ساكن جديد
              </h3>
              <button onClick={() => setIsNewTenantModalOpen(false)} className="p-2 hover:bg-white rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleQuickAddTenant} className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">الاسم بالكامل</label>
                <input 
                  type="text" 
                  required
                  value={newTenantForm.name}
                  onChange={(e) => setNewTenantForm({...newTenantForm, name: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="مثال: أحمد محمد علي"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">رقم الهوية</label>
                  <input 
                    type="text" 
                    required
                    value={newTenantForm.idNumber}
                    onChange={(e) => setNewTenantForm({...newTenantForm, idNumber: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="10XXXXXXXX"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">رقم الجوال</label>
                  <input 
                    type="tel" 
                    required
                    value={newTenantForm.phone}
                    onChange={(e) => setNewTenantForm({...newTenantForm, phone: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="05XXXXXXXX"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">البريد الإلكتروني (اختياري)</label>
                <input 
                  type="email" 
                  value={newTenantForm.email}
                  onChange={(e) => setNewTenantForm({...newTenantForm, email: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="name@example.com"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button 
                  type="submit"
                  className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/20"
                >
                  حفظ المستأجر
                </button>
                <button 
                  type="button"
                  onClick={() => setIsNewTenantModalOpen(false)}
                  className="flex-1 bg-slate-100 text-slate-600 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
