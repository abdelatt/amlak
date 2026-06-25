import { useState, useMemo, FormEvent } from 'react';
import React from 'react';
import { useApp } from '../AppContext';
import { Search, Filter, Home, Building2, User, AlertCircle, CheckCircle2, XCircle, Wrench, FileText, UserPlus, X } from 'lucide-react';
import { cn, formatCurrency } from '../lib/utils';
import ApartmentDetailsModal from '../components/ApartmentDetailsModal';
import { Apartment, Contract, Tenant } from '../types';

interface ApartmentCardProps {
  key?: string | number;
  apt: Apartment;
  building: any;
  tenant: Tenant | undefined;
  onClick: () => void;
  getStatusBadge: (status: string) => React.ReactNode;
}

function ApartmentCard({ apt, building, tenant, onClick, getStatusBadge }: ApartmentCardProps) {
  return (
    <div 
      onClick={onClick}
      className={cn(
        "bg-white p-4 rounded-2xl border border-slate-200 shadow-sm transition-all cursor-pointer group relative overflow-hidden",
        apt.status === 'available' ? "hover:shadow-[0_0_20px_rgba(16,185,129,0.15)] hover:border-emerald-200" : "hover:shadow-md"
      )}
    >
      <div className="flex justify-between items-start mb-4">
        <div className={cn(
          "w-10 h-10 rounded-xl flex items-center justify-center transition-colors relative",
          apt.status === 'available' ? "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100" :
          apt.status === 'occupied' ? "bg-blue-50 text-blue-600 group-hover:bg-blue-100" : "bg-amber-50 text-amber-600 group-hover:bg-amber-100"
        )}>
          {apt.status === 'occupied' && tenant ? (
            <span className="text-sm font-bold">{tenant.name.charAt(0)}</span>
          ) : (
            <Home className="w-5 h-5" />
          )}
          {apt.status === 'maintenance' && (
            <div className="absolute -top-1 -left-1 w-4 h-4 bg-amber-500 rounded-full flex items-center justify-center border-2 border-white">
              <Wrench className="w-2 h-2 text-white" />
            </div>
          )}
        </div>
        {getStatusBadge(apt.status)}
      </div>
      
      <div className="space-y-1">
        <h4 className="font-bold text-slate-800">وحدة {apt.apartmentNumber}</h4>
        <p className="text-xs text-slate-500 flex items-center">
          <Building2 className="w-3 h-3 ml-1" />
          {building?.name} • دور {apt.floorNumber}
        </p>
      </div>

      {apt.status === 'occupied' && tenant && (
        <div className="mt-4 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <User className="w-3 h-3 text-slate-400" />
            <span className="text-xs font-bold text-slate-700 truncate">{tenant.name}</span>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm font-bold text-blue-600">{formatCurrency(apt.price || 0)}</span>
        <button className="text-[10px] font-bold text-slate-400 uppercase tracking-wider group-hover:text-blue-600 transition-colors">التفاصيل</button>
      </div>
    </div>
  );
}

export default function Apartments() {
  const { 
    buildings, 
    apartments, 
    setApartments, 
    tenants, 
    setTenants,
    contracts, 
    setContracts, 
    maintenanceRequests, 
    invoices, 
    setError 
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [groupByBuilding, setGroupByBuilding] = useState(false);
  const [selectedApartment, setSelectedApartment] = useState<Apartment | null>(null);
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [editPrice, setEditPrice] = useState('');
  
  // Contract Modal State
  const [isAddContractModalOpen, setIsAddContractModalOpen] = useState(false);
  const [isNewTenantModalOpen, setIsNewTenantModalOpen] = useState(false);
  const [contractForm, setContractForm] = useState({
    tenantId: '',
    startDate: '',
    endDate: '',
    annualRent: '',
    deposit: '',
    paymentFrequency: 'monthly' as any
  });
  const [newTenantForm, setNewTenantForm] = useState({
    name: '',
    idNumber: '',
    phone: '',
    email: ''
  });

  const filteredApartments = useMemo(() => {
    return apartments.filter(apt => {
      const matchesSearch = apt.apartmentNumber.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'all' || apt.status === statusFilter;
      const matchesBuilding = buildingFilter === 'all' || apt.buildingId === buildingFilter;
      const matchesFloor = floorFilter === 'all' || apt.floorNumber.toString() === floorFilter;
      
      const price = apt.price || 0;
      const matchesMinPrice = !minPrice || price >= parseInt(minPrice);
      const matchesMaxPrice = !maxPrice || price <= parseInt(maxPrice);
      
      return matchesSearch && matchesStatus && matchesBuilding && matchesFloor && matchesMinPrice && matchesMaxPrice;
    }).sort((a, b) => a.apartmentNumber.localeCompare(b.apartmentNumber));
  }, [apartments, searchTerm, statusFilter, buildingFilter, floorFilter, minPrice, maxPrice]);

  const handleEditPrice = () => {
    if (!selectedApartment) return;
    setEditPrice(selectedApartment.price?.toString() || '25000');
    setIsEditingPrice(true);
  };

  const handleSavePrice = async () => {
    if (!selectedApartment) return;
    try {
      const price = parseInt(editPrice);
      if (isNaN(price) || price <= 0) throw new Error('يرجى إدخال سعر صحيح');
      
      const updated = apartments.map(a => 
        a.id === selectedApartment.id ? { ...a, price } : a
      );
      await setApartments(updated);
      setSelectedApartment({ ...selectedApartment, price });
      setIsEditingPrice(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddContract = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!selectedApartment) return;
      if (!contractForm.tenantId) throw new Error('يرجى اختيار المستأجر');
      
      const rent = parseInt(contractForm.annualRent);
      const deposit = parseInt(contractForm.deposit) || 0;

      const newContract: Contract = {
        id: `cnt-${Date.now()}`,
        tenantId: contractForm.tenantId,
        apartmentId: selectedApartment.id,
        startDate: contractForm.startDate,
        endDate: contractForm.endDate,
        annualRent: rent,
        deposit: deposit,
        status: 'active',
        paymentFrequency: contractForm.paymentFrequency,
        renewalReminderDays: 30
      };

      const updatedApartments = apartments.map(a => 
        a.id === selectedApartment.id 
          ? { ...a, status: 'occupied' as const, tenantId: contractForm.tenantId } 
          : a
      );
      
      await setContracts([newContract, ...contracts]);
      await setApartments(updatedApartments);

      setIsAddContractModalOpen(false);
      setSelectedApartment(null);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleQuickAddTenant = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const tenantId = `tnt-${Date.now()}`;
      const newTenant: Tenant = {
        id: tenantId,
        ...newTenantForm,
        joinDate: new Date().toISOString().split('T')[0],
        status: 'active'
      };
      await setTenants([...tenants, newTenant]);
      setContractForm(prev => ({ ...prev, tenantId }));
      setIsNewTenantModalOpen(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'available':
        return <span className="bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-bold">متاح</span>;
      case 'occupied':
        return <span className="bg-red-100 text-red-700 px-2.5 py-1 rounded-full text-xs font-bold">مؤجر</span>;
      case 'maintenance':
        return <span className="bg-amber-100 text-amber-700 px-2.5 py-1 rounded-full text-xs font-bold">صيانة</span>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">إدارة الوحدات</h2>
          <p className="text-slate-500 text-sm font-medium">عرض وإدارة جميع الشقق السكنية والمرافق</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text"
              placeholder="البحث برقم الوحدة..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-10 pl-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select 
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[140px]"
            >
              <option value="all">كل العقارات</option>
              {buildings.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select 
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[120px]"
            >
              <option value="all">كل الأدوار</option>
              {Array.from(new Set(apartments.map(a => a.floorNumber))).sort((a: number, b: number) => a - b).map(floor => (
                <option key={floor} value={floor.toString()}>دور {floor}</option>
              ))}
            </select>
            <button 
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={cn(
                "px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all border",
                showAdvancedFilters 
                  ? "bg-blue-50 text-blue-600 border-blue-200 shadow-sm" 
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              )}
            >
              <Filter className="w-4 h-4" />
              <span>تصفية متقدمة</span>
            </button>
            <button 
              onClick={() => setGroupByBuilding(!groupByBuilding)}
              className={cn(
                "px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all border",
                groupByBuilding 
                  ? "bg-emerald-50 text-emerald-600 border-emerald-200 shadow-sm" 
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              )}
            >
              <Building2 className="w-4 h-4" />
              <span>تجميع حسب العقار</span>
            </button>
            {(statusFilter !== 'all' || buildingFilter !== 'all' || floorFilter !== 'all' || minPrice || maxPrice || searchTerm) && (
              <button 
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setBuildingFilter('all');
                  setFloorFilter('all');
                  setMinPrice('');
                  setMaxPrice('');
                }}
                className="px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl text-sm font-bold hover:bg-red-100 transition-colors"
              >
                مسح التصفية
              </button>
            )}
          </div>
        </div>

        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-slate-100 animate-in slide-in-from-top-2 duration-300">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pr-1">الحالة</label>
              <select 
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">جميع الحالات</option>
                <option value="available">متاح</option>
                <option value="occupied">مؤجر</option>
                <option value="maintenance">صيانة</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pr-1">نطاق السعر (ريال)</label>
              <div className="flex gap-2">
                <input 
                  type="number"
                  placeholder="من"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-1/2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <input 
                  type="number"
                  placeholder="إلى"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-1/2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Apartments Grid */}
      {groupByBuilding ? (
        <div className="space-y-8">
          {buildings.filter(b => buildingFilter === 'all' || b.id === buildingFilter).map(building => {
            const buildingApartments = filteredApartments.filter(a => a.buildingId === building.id);
            if (buildingApartments.length === 0) return null;

            return (
              <div key={building.id} className="space-y-4">
                <div className="flex items-center gap-3 px-1">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">{building.name}</h3>
                    <p className="text-xs text-slate-500 font-medium">{buildingApartments.length} وحدات</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {buildingApartments.map(apt => (
                    <ApartmentCard 
                      key={apt.id} 
                      apt={apt} 
                      building={building} 
                      tenant={tenants.find(t => t.id === apt.tenantId)}
                      onClick={() => setSelectedApartment(apt)}
                      getStatusBadge={getStatusBadge}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredApartments.map(apt => {
            const building = buildings.find(b => b.id === apt.buildingId);
            const tenant = tenants.find(t => t.id === apt.tenantId);
            
            return (
              <ApartmentCard 
                key={apt.id} 
                apt={apt} 
                building={building} 
                tenant={tenant}
                onClick={() => setSelectedApartment(apt)}
                getStatusBadge={getStatusBadge}
              />
            );
          })}
        </div>
      )}

      {filteredApartments.length === 0 && (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-200">
          <Home className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">لم يتم العثور على وحدات تطابق البحث</p>
        </div>
      )}

      {/* Details Modal */}
      {selectedApartment && (
        <ApartmentDetailsModal 
          apartment={selectedApartment}
          building={buildings.find(b => b.id === selectedApartment.buildingId)}
          tenants={tenants}
          contracts={contracts}
          maintenanceRequests={maintenanceRequests}
          invoices={invoices}
          onClose={() => {
            setSelectedApartment(null);
            setIsEditingPrice(false);
          }}
          onEditPrice={handleEditPrice}
          onAddContract={() => {
            setContractForm({
              tenantId: '',
              startDate: new Date().toISOString().split('T')[0],
              endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
              annualRent: selectedApartment.price?.toString() || '25000',
              deposit: (selectedApartment.price ? (selectedApartment.price * 0.05) : 1000).toString(),
              paymentFrequency: 'monthly'
            });
            setIsAddContractModalOpen(true);
          }}
          isEditing={isEditingPrice}
          editPrice={editPrice}
          setEditPrice={setEditPrice}
          onSavePrice={handleSavePrice}
          onCancelEdit={() => setIsEditingPrice(false)}
        />
      )}

      {/* Add Contract Modal (Shared from Buildings.tsx logic) */}
      {isAddContractModalOpen && selectedApartment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-xl font-bold text-slate-800">إنشاء عقد للوحدة {selectedApartment.apartmentNumber}</h3>
              <button onClick={() => setIsAddContractModalOpen(false)} className="p-2 hover:bg-white rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddContract} className="p-6 space-y-6" dir="rtl">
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
                  <label className="text-sm font-bold text-slate-700">دورية الدفع</label>
                  <select 
                    value={contractForm.paymentFrequency}
                    onChange={(e) => setContractForm({...contractForm, paymentFrequency: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="monthly">شهري</option>
                    <option value="quarterly">ربع سنوي</option>
                    <option value="semi-annually">نصف سنوي</option>
                    <option value="annually">سنوي</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">مبلغ التأمين</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      value={contractForm.deposit}
                      onChange={(e) => setContractForm({...contractForm, deposit: e.target.value})}
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-xs">ريال</span>
                  </div>
                </div>
              </div>
              <div className="flex gap-3 pt-4">
                <button type="submit" className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors">إتمام التعاقد</button>
                <button type="button" onClick={() => setIsAddContractModalOpen(false)} className="flex-1 bg-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Tenant Modal */}
      {isNewTenantModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-xl font-bold text-slate-800">إضافة ساكن جديد</h3>
              <button onClick={() => setIsNewTenantModalOpen(false)} className="p-2 hover:bg-white rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleQuickAddTenant} className="p-6 space-y-4" dir="rtl">
              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">الاسم الكامل</label>
                <input 
                  type="text" 
                  required 
                  value={newTenantForm.name}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, name: e.target.value })}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">رقم الهوية</label>
                <input 
                  type="text" 
                  required 
                  value={newTenantForm.idNumber}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, idNumber: e.target.value })}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">رقم الجوال</label>
                <input 
                  type="tel" 
                  required 
                  value={newTenantForm.phone}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, phone: e.target.value })}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">البريد الإلكتروني (اختياري)</label>
                <input 
                  type="email" 
                  value={newTenantForm.email}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, email: e.target.value })}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div className="pt-4 flex gap-3">
                <button type="submit" className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors">إضافة المستأجر</button>
                <button type="button" onClick={() => setIsNewTenantModalOpen(false)} className="flex-1 bg-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
