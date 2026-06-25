import React, { useState, FormEvent, useEffect, ChangeEvent } from 'react';
import { useApp } from '../AppContext';
import { Building2, MapPin, Layers, CheckCircle2, XCircle, Wrench, Clock, AlertCircle, Plus, X, User, DollarSign, Calendar, Search, UserPlus, FileText, Image as ImageIcon, Upload, Trash2, ChevronRight, ChevronLeft, ExternalLink } from 'lucide-react';
import { cn, formatCurrency, formatDate } from '../lib/utils';
import { handlePrint } from '../lib/pdfService';
import { Printer } from 'lucide-react';
import { Apartment, Contract, Tenant } from '../types';
import ApartmentDetailsModal from '../components/ApartmentDetailsModal';

export default function Buildings() {
  const { 
    buildings: allBuildings, 
    setBuildings: setAllBuildings, 
    apartments: allApartments, 
    setApartments: setAllApartments, 
    maintenanceRequests, 
    tenants, 
    setTenants,
    contracts, 
    setContracts, 
    invoices, 
    setError 
  } = useApp();
  const [selectedBuilding, setSelectedBuilding] = useState<string | undefined>(allBuildings[0]?.id);
  const [isAddBuildingModalOpen, setIsAddBuildingModalOpen] = useState(false);
  const [selectedApartment, setSelectedApartment] = useState<Apartment | null>(null);
  const [isEditingApartment, setIsEditingApartment] = useState(false);
  const [editApartmentPrice, setEditApartmentPrice] = useState<string>('');
  const [apartmentSearchTerm, setApartmentSearchTerm] = useState('');
  const [buildingSearchTerm, setBuildingSearchTerm] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  // Contract Modal State
  const [isAddContractModalOpen, setIsAddContractModalOpen] = useState(false);
  const [isNewTenantModalOpen, setIsNewTenantModalOpen] = useState(false);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [mapAddress, setMapAddress] = useState('');

  const openMapModal = (address: string) => {
    setMapAddress(address);
    setIsMapModalOpen(true);
  };

  const [newTenantForm, setNewTenantForm] = useState({
    name: '',
    idNumber: '',
    phone: '',
    email: ''
  });

  const [contractForm, setContractForm] = useState({
    tenantId: '',
    startDate: '',
    endDate: '',
    annualRent: '',
    deposit: '',
    paymentFrequency: 'monthly' as any
  });

  // Ensure a building is selected if none is currently selected
  useEffect(() => {
    if (!selectedBuilding && allBuildings.length > 0) {
      setSelectedBuilding(allBuildings[0].id);
    }
    setActiveImageIndex(0);
  }, [allBuildings, selectedBuilding]);

  const [buildingForm, setBuildingForm] = useState({
    name: '',
    address: '',
    floors: '',
    apartmentsPerFloor: '',
    isCustomFloorConfig: false,
    floorCounts: [] as string[]
  });

  const updateFloorCounts = (floorsNum: number) => {
    const newCounts = Array(floorsNum).fill(buildingForm.apartmentsPerFloor || '4');
    setBuildingForm(prev => ({ ...prev, floorCounts: newCounts }));
  };

  const building = allBuildings.find(b => b.id === selectedBuilding);
  const buildingApartments = allApartments.filter(a => a.buildingId === selectedBuilding);
  
  const totalUnits = building 
    ? (building.floorCounts ? building.floorCounts.reduce((a, b) => a + b, 0) : building.floors * building.apartmentsPerFloor)
    : 0;
  const occupiedCount = buildingApartments.filter(a => a.status === 'occupied').length;
  const maintenanceCount = buildingApartments.filter(a => a.status === 'maintenance').length;
  const availableCount = totalUnits - occupiedCount - maintenanceCount;

  const buildingMaintenance = maintenanceRequests
    .filter(mr => allApartments.some(apt => apt.id === mr.apartmentId && apt.buildingId === selectedBuilding))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const activeMaintenanceCount = buildingMaintenance.filter(r => r.status === 'pending' || r.status === 'in_progress').length;

  // Group apartments by floor
  const floors = Array.from({ length: building?.floors || 0 }, (_, i) => i + 1).reverse();

  const handleAddBuilding = (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!buildingForm.name.trim()) throw new Error('يرجى إدخال اسم العقار');
      if (!buildingForm.address.trim()) throw new Error('يرجى إدخال عنوان العقار');
      
      const floorsNum = parseInt(buildingForm.floors);
      if (isNaN(floorsNum) || floorsNum <= 0) throw new Error('عدد الأدوار يجب أن يكون أكبر من صفر');

      const defaultAptCount = parseInt(buildingForm.apartmentsPerFloor) || 0;
      if (!buildingForm.isCustomFloorConfig && (isNaN(defaultAptCount) || defaultAptCount <= 0)) {
        throw new Error('يرجى إدخال عدد شقق صحيح');
      }

      const newId = `bld-${Date.now()}`;
      const floorCounts = buildingForm.isCustomFloorConfig 
        ? buildingForm.floorCounts.map((c, i) => {
            const count = parseInt(c);
            if (isNaN(count) || count < 0) throw new Error(`عدد الشقق في الدور ${i+1} غير صحيح`);
            return count;
          })
        : Array(floorsNum).fill(defaultAptCount);

      const newBuilding = {
        id: newId,
        name: buildingForm.name,
        address: buildingForm.address,
        floors: floorsNum,
        apartmentsPerFloor: Math.max(...floorCounts, defaultAptCount),
        floorCounts: floorCounts,
        image: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&q=80&w=400'
      };

      // Generate apartments for the new building
      const newApts: any[] = [];
      for (let f = 1; f <= floorsNum; f++) {
        const aptCount = floorCounts[f - 1];
        for (let a = 1; a <= aptCount; a++) {
          newApts.push({
            id: `apt-${newId}-${f}-${a}`,
            buildingId: newId,
            apartmentNumber: `${f}0${a}`,
            floorNumber: f,
            status: 'available',
            type: 'apartment',
            price: 25000 + (f * 1000)
          });
        }
      }

      setAllBuildings([newBuilding, ...allBuildings]);
      setAllApartments([...newApts, ...allApartments]);
      setSelectedBuilding(newId);
      setIsAddBuildingModalOpen(false);
      setBuildingForm({ name: '', address: '', floors: '', apartmentsPerFloor: '', isCustomFloorConfig: false, floorCounts: [] });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إضافة العقار');
    }
  };

  const handleSaveApartment = async () => {
    try {
      if (!selectedApartment) return;
      const newPrice = parseFloat(editApartmentPrice);
      if (isNaN(newPrice) || newPrice < 0) throw new Error('يرجى إدخال سعر صحيح');

      const updatedApartments = allApartments.map(apt => 
        apt.id === selectedApartment.id 
          ? { ...apt, price: newPrice } 
          : apt
      );

      // Update active contracts associated with this apartment
      const updatedContracts = contracts.map(contract => {
        if (contract.apartmentId === selectedApartment.id && contract.status === 'active') {
          return { ...contract, annualRent: newPrice };
        }
        return contract;
      });

      await setAllApartments(updatedApartments);
      await setContracts(updatedContracts);
      setSelectedApartment({ ...selectedApartment, price: newPrice });
      setIsEditingApartment(false);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء حفظ بيانات الشقة');
    }
  };

  const startEditing = () => {
    setEditApartmentPrice(selectedApartment?.price?.toString() || '25000');
    setIsEditingApartment(true);
  };

  const closeApartmentModal = () => {
    setSelectedApartment(null);
    setIsEditingApartment(false);
  };

  const openAddContractModal = () => {
    if (!selectedApartment) return;
    setContractForm({
      tenantId: '',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
      annualRent: selectedApartment.price?.toString() || '25000',
      deposit: (selectedApartment.price ? (selectedApartment.price * 0.05) : 1000).toString(),
      paymentFrequency: 'monthly'
    });
    setIsAddContractModalOpen(true);
  };

  const handleAddContract = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!selectedApartment) return;
      if (!contractForm.tenantId) throw new Error('يرجى اختيار المستأجر');
      if (!contractForm.startDate) throw new Error('يرجى تحديد تاريخ البدء');
      if (!contractForm.endDate) throw new Error('يرجى تحديد تاريخ الانتهاء');
      
      const start = new Date(contractForm.startDate);
      const end = new Date(contractForm.endDate);
      if (end <= start) throw new Error('تاريخ انتهاء العقد يجب أن يكون بعد تاريخ البدء');
      
      const rent = parseInt(contractForm.annualRent);
      if (isNaN(rent) || rent <= 0) throw new Error('الإيجار السنوي يجب أن يكون أكبر من صفر');

      const deposit = parseInt(contractForm.deposit) || 0;

      const newContract: Contract = {
        id: `cnt-${Date.now()}`,
        tenantId: contractForm.tenantId,
        apartmentId: selectedApartment.id,
        startDate: contractForm.startDate,
        endDate: contractForm.endDate,
        annualRent: rent,
        deposit: deposit,
        status: 'active' as const,
        paymentFrequency: contractForm.paymentFrequency,
        renewalReminderDays: 30
      };

      // 1. Update Apartment State
      const updatedApartments = allApartments.map(a => 
        a.id === selectedApartment.id 
          ? { ...a, status: 'occupied' as const, tenantId: contractForm.tenantId } 
          : a
      );
      
      // 2. Add Contract
      await setContracts([newContract, ...contracts]);
      
      // 3. Update Apartments
      await setAllApartments(updatedApartments);

      setIsAddContractModalOpen(false);
      setSelectedApartment(null);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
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
      const newTenant: Tenant = {
        id: tenantId,
        ...newTenantForm,
        joinDate: new Date().toISOString().split('T')[0],
        status: 'active' as const
      };
      
      await setTenants([...tenants, newTenant]);
      setContractForm(prev => ({ ...prev, tenantId }));
      setIsNewTenantModalOpen(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !building) return;

    if (file.size > 2 * 1024 * 1024) {
      setError('حجم الصورة كبير جداً. الحد الأقصى هو 2 ميجابايت');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = reader.result as string;
      const updatedBuildings = allBuildings.map(b => 
        b.id === building.id 
          ? { ...b, images: [...(b.images || []), base64String] } 
          : b
      );
      await setAllBuildings(updatedBuildings);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = async (imageIndex: number) => {
    if (!building) return;
    const updatedImages = building.images?.filter((_, index) => index !== imageIndex);
    const updatedBuildings = allBuildings.map(b => 
      b.id === building.id 
        ? { ...b, images: updatedImages } 
        : b
    );
    await setAllBuildings(updatedBuildings);
  };

  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'in_progress': return <Wrench className="w-4 h-4 text-blue-500" />;
      case 'pending': return <Clock className="w-4 h-4 text-amber-500" />;
      default: return <AlertCircle className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-slate-800">إدارة الأملاك</h2>
        <button 
          onClick={() => setIsAddBuildingModalOpen(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center shadow-sm"
        >
          <Plus className="w-4 h-4 ml-2" />
          إضافة عقار جديد
        </button>
      </div>

      {showSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <p className="text-sm font-bold">تم تنفيذ العملية بنجاح</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Building List */}
        <div className="lg:col-span-1 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="ابحث عن عقار..." 
              value={buildingSearchTerm}
              onChange={(e) => setBuildingSearchTerm(e.target.value)}
              className="w-full pl-4 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div className="space-y-3 max-h-[calc(100vh-250px)] overflow-y-auto pr-1 custom-scrollbar">
            {allBuildings
              .filter(b => {
                const search = buildingSearchTerm.toLowerCase().trim();
                return !search || 
                       b.name.toLowerCase().includes(search) || 
                       b.address.toLowerCase().includes(search);
              })
              .map(b => (
                <button
                  key={b.id}
                  onClick={() => setSelectedBuilding(b.id)}
                  className={cn(
                    "w-full text-right p-4 rounded-xl border transition-all duration-200",
                    selectedBuilding === b.id
                      ? "bg-blue-50 border-blue-200 shadow-sm"
                      : "bg-white border-slate-200 hover:border-blue-300 hover:shadow-sm"
                  )}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center truncate">
                      <Building2 className={cn("w-5 h-5 ml-2", selectedBuilding === b.id ? "text-blue-600" : "text-slate-400")} />
                      <h3 className={cn("font-bold truncate", selectedBuilding === b.id ? "text-blue-900" : "text-slate-700")}>{b.name}</h3>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openMapModal(b.address);
                      }}
                      className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-blue-600 transition-colors"
                      title="عرض على الخريطة"
                    >
                      <MapPin className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center text-xs text-slate-500 mb-1">
                    <MapPin className="w-3.5 h-3.5 ml-1" />
                    <span className="truncate">{b.address}</span>
                  </div>
                  <div className="flex items-center text-xs text-slate-500">
                    <Layers className="w-3.5 h-3.5 ml-1" />
                    {b.floors} أدوار • {b.floors * (b.apartmentsPerFloor || 0)} وحدة
                  </div>
                </button>
              ))}
            
            {allBuildings.length > 0 && allBuildings.filter(b => {
              const search = buildingSearchTerm.toLowerCase().trim();
              return !search || b.name.toLowerCase().includes(search) || b.address.toLowerCase().includes(search);
            }).length === 0 && (
              <div className="text-center py-10 px-4">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500">لا توجد عقارات تطابق البحث</p>
                <button 
                  onClick={() => setBuildingSearchTerm('')}
                  className="text-blue-600 text-xs font-bold mt-2 hover:underline"
                >
                  مسح البحث
                </button>
              </div>
            )}

            {allBuildings.length === 0 && (
              <div className="text-center py-10 px-4">
                <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500">لا توجد عقارات حالياً</p>
              </div>
            )}
          </div>
        </div>

        {/* Building Details */}
        <div className="lg:col-span-3 space-y-6">
          {allBuildings.length > 0 && !building && (
            <div className="flex items-center justify-center bg-white rounded-xl border border-dashed border-slate-300 min-h-[400px]">
              <div className="text-center">
                <Building2 className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                <p className="text-slate-500 font-bold">يرجى اختيار عقار من القائمة لعرض تفاصيله</p>
              </div>
            </div>
          )}

          {allBuildings.length === 0 && (
            <div className="flex items-center justify-center bg-white rounded-xl border border-dashed border-slate-300 min-h-[400px]">
              <div className="text-center">
                <Plus className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                <p className="text-slate-500 font-bold mb-4">لم يتم إضافة أي عقارات بعد</p>
                <button 
                  onClick={() => setIsAddBuildingModalOpen(true)}
                  className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700 transition-colors"
                >
                  إضافة أول عقار
                </button>
              </div>
            </div>
          )}

          {building && (
            <>
              {/* Building Gallery */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
                <div className="relative group aspect-video md:aspect-[21/9]">
                  {building.images && building.images.length > 0 ? (
                    <>
                      <img 
                        src={building.images[activeImageIndex]} 
                        alt={building.name} 
                        className="w-full h-full object-cover transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-60"></div>
                      
                      <div className="absolute bottom-4 right-4 flex gap-2">
                        <label className="bg-white/90 backdrop-blur-sm p-2 rounded-lg cursor-pointer hover:bg-white transition-all shadow-lg flex items-center gap-2 text-xs font-bold text-slate-800">
                          <Upload className="w-4 h-4 text-blue-600" />
                          إضافة صورة
                          <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                        </label>
                        <button 
                          onClick={() => handleRemoveImage(activeImageIndex)}
                          className="bg-red-500/90 backdrop-blur-sm p-2 rounded-lg hover:bg-red-600 transition-all shadow-lg text-white"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {building.images.length > 1 && (
                        <div className="absolute inset-y-0 left-0 right-0 flex items-center justify-between px-4 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={() => setActiveImageIndex((prev) => (prev - 1 + building.images!.length) % building.images!.length)}
                            className="p-2 bg-white/80 backdrop-blur-sm rounded-full shadow-lg hover:bg-white transition-all"
                          >
                            <ChevronRight className="w-5 h-5 text-slate-800" />
                          </button>
                          <button 
                            onClick={() => setActiveImageIndex((prev) => (prev + 1) % building.images!.length)}
                            className="p-2 bg-white/80 backdrop-blur-sm rounded-full shadow-lg hover:bg-white transition-all"
                          >
                            <ChevronLeft className="w-5 h-5 text-slate-800" />
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-slate-400 gap-4">
                      <div className="w-16 h-16 rounded-full bg-slate-200 flex items-center justify-center">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                      <div className="text-center">
                        <p className="font-bold text-slate-500">لا توجد صور لهذا العقار</p>
                        <label className="text-blue-600 text-xs font-bold mt-2 cursor-pointer hover:underline inline-flex items-center gap-1">
                          <Plus className="w-3 h-3" />
                          تحميل صورة الآن
                          <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
                
                {building.images && building.images.length > 0 && (
                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3 overflow-x-auto custom-scrollbar">
                    {building.images.map((img, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveImageIndex(idx)}
                        className={cn(
                          "relative w-20 h-14 rounded-lg overflow-hidden flex-shrink-0 border-2 transition-all",
                          activeImageIndex === idx ? "border-blue-500 ring-2 ring-blue-100 scale-105" : "border-transparent opacity-60 hover:opacity-100"
                        )}
                      >
                        <img src={img} className="w-full h-full object-cover" />
                      </button>
                    ))}
                    <label className="w-20 h-14 rounded-lg bg-white border-2 border-dashed border-slate-200 flex flex-col items-center justify-center flex-shrink-0 cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-all text-slate-400">
                      <Plus className="w-5 h-5" />
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                    </label>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8 pb-6 border-b border-slate-100">
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">{building.name}</h3>
                    <div className="flex items-center gap-2">
                      <p className="text-slate-500 flex items-center text-sm">
                        <MapPin className="w-4 h-4 ml-1" />
                        {building.address}
                      </p>
                      <button 
                        onClick={() => openMapModal(building.address)}
                        className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2 py-1 rounded-lg transition-all flex items-center gap-1"
                        title="عرض على الخريطة"
                      >
                        <MapPin className="w-3 h-3" />
                        عرض الموقع
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4">
                    <div className="flex items-center bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ml-2"></span>
                      <span className="text-sm font-bold text-emerald-700">{availableCount} متاح</span>
                    </div>
                    <div className="flex items-center bg-red-50 px-3 py-1.5 rounded-lg border border-red-100">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 ml-2"></span>
                      <span className="text-sm font-bold text-red-700">{occupiedCount} مؤجر</span>
                    </div>
                    <div className="flex items-center bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-100">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ml-2"></span>
                      <span className="text-sm font-bold text-amber-700">{activeMaintenanceCount} صيانة</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                    <h4 className="text-sm font-bold text-slate-700 mb-4 flex items-center">
                      <Layers className="w-4 h-4 ml-2 text-blue-600" />
                      إحصائيات الوحدات
                    </h4>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600">إجمالي الوحدات</span>
                        <span className="text-sm font-bold text-slate-900">{totalUnits}</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div 
                          className="bg-blue-600 h-2 rounded-full" 
                          style={{ width: `${totalUnits > 0 ? (occupiedCount / totalUnits) * 100 : 0}%` }}
                        ></div>
                      </div>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>نسبة الإشغال: {totalUnits > 0 ? Math.round((occupiedCount / totalUnits) * 100) : 0}%</span>
                        <span>{occupiedCount} من {totalUnits}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                    <h4 className="text-sm font-bold text-slate-700 mb-4 flex items-center">
                      <Wrench className="w-4 h-4 ml-2 text-blue-600" />
                      طلبات الصيانة الأخيرة
                    </h4>
                    <div className="space-y-3">
                      {buildingMaintenance.length > 0 ? (
                        buildingMaintenance.slice(0, 3).map(mr => {
                          const apt = buildingApartments.find(a => a.id === mr.apartmentId);
                          return (
                            <div key={mr.id} className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-100">
                              <div className="flex items-center">
                                {getStatusIcon(mr.status)}
                                <div className="mr-2">
                                  <p className="text-xs font-bold text-slate-800">{mr.title}</p>
                                  <p className="text-[10px] text-slate-500">شقة {apt?.apartmentNumber}</p>
                                </div>
                              </div>
                              <span className="text-[10px] text-slate-400">{formatDate(mr.date)}</span>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-slate-400 text-center py-4 italic">لا توجد طلبات صيانة حالية</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-4 mb-8">
                  <div className="flex justify-between items-center bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <h4 className="text-sm font-bold text-slate-700 flex items-center">
                      <Layers className="w-4 h-4 ml-2 text-blue-600" />
                      قائمة الوحدات السكنية ({buildingApartments.length})
                    </h4>
                  </div>
                  
                  <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                    <table className="w-full text-right text-sm">
                      <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                        <tr>
                          <th className="px-6 py-4">رقم الوحدة</th>
                          <th className="px-6 py-4">الدور</th>
                          <th className="px-6 py-4 shadow-sm">الحالة</th>
                          <th className="px-6 py-4">المستأجر</th>
                          <th className="px-6 py-4">الإيجار السنوي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {buildingApartments.length > 0 ? (
                          buildingApartments.sort((a, b) => a.apartmentNumber.localeCompare(b.apartmentNumber)).map(apt => {
                            const tenant = tenants.find(t => t.id === apt.tenantId);
                            return (
                              <tr 
                                key={apt.id} 
                                onClick={() => setSelectedApartment(apt)}
                                className="hover:bg-slate-50 cursor-pointer transition-colors group"
                              >
                                <td className="px-6 py-4 font-bold text-slate-800">شقة {apt.apartmentNumber}</td>
                                <td className="px-6 py-4 text-slate-600">{apt.floorNumber}</td>
                                <td className="px-6 py-4">
                                  <span className={cn(
                                    "text-[10px] font-bold px-2 py-1 rounded-lg",
                                    apt.status === 'available' && "bg-emerald-100 text-emerald-700",
                                    apt.status === 'occupied' && "bg-blue-100 text-blue-700",
                                    apt.status === 'maintenance' && "bg-amber-100 text-amber-700"
                                  )}>
                                    {apt.status === 'available' ? 'متاح' : apt.status === 'occupied' ? 'مؤجر' : 'صيانة'}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-slate-600">
                                  {apt.status === 'occupied' && tenant ? (
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-[10px] font-bold text-blue-600">
                                        {tenant.name.charAt(0)}
                                      </div>
                                      <span className="font-medium">{tenant.name}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-300">-</span>
                                  )}
                                </td>
                                <td className="px-6 py-4 font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                  {formatCurrency(apt.price)}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-6 py-8 text-center text-slate-400 italic">
                              لا توجد وحدات سكنية مسجلة في هذا العقار
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-6">
                  {floors.map(floor => {
                    const floorApts = buildingApartments.filter(a => a.floorNumber === floor);
                    const floorConfigCount = building.floorCounts ? building.floorCounts[floor - 1] : building.apartmentsPerFloor;
                    
                    // Generate empty slots if no data
                    const slots = Array.from({ length: floorConfigCount }, (_, i) => {
                      return floorApts[i] || { id: `empty-${floor}-${i}`, floorNumber: floor, apartmentNumber: `${floor}0${i+1}`, status: 'available', price: 0 };
                    });

                    return (
                      <div key={floor} className="flex items-stretch">
                        <div className="w-24 flex-shrink-0 bg-slate-100 rounded-r-lg flex items-center justify-center border border-l-0 border-slate-200">
                          <span className="font-bold text-slate-600">الدور {floor}</span>
                        </div>
                        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 border border-slate-200 rounded-l-lg">
                          {slots.map(apt => (
                            <div 
                              key={apt.id}
                              onClick={() => setSelectedApartment(apt)}
                              className={cn(
                                "group relative p-4 rounded-xl border-2 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 hover:shadow-lg hover:-translate-y-1",
                                apt.status === 'available' && "bg-white border-emerald-100 hover:border-emerald-500",
                                apt.status === 'occupied' && "bg-slate-50 border-slate-200 opacity-80 hover:opacity-100",
                                apt.status === 'maintenance' && "bg-white border-amber-100 hover:border-amber-500"
                              )}
                            >
                              {/* Removed redundant status icon overlay as per user request for indicator next to number */}

                              {/* Status Indicator Dot next to number */}
                              <div className="flex items-center gap-2 mb-1">
                                <div className={cn(
                                  "w-2.5 h-2.5 rounded-full transition-all duration-300 group-hover:scale-125 group-hover:ring-4",
                                  apt.status === 'available' && "bg-emerald-500 group-hover:ring-emerald-100 shadow-[0_0_8px_rgba(16,185,129,0.4)]",
                                  apt.status === 'occupied' && "bg-slate-300 group-hover:ring-slate-100",
                                  apt.status === 'maintenance' && "bg-amber-500 group-hover:ring-amber-100 shadow-[0_0_8px_rgba(245,158,11,0.4)]"
                                )} />
                                <span className={cn(
                                  "text-xl font-black transition-colors",
                                  apt.status === 'available' && "text-slate-800 group-hover:text-emerald-600",
                                  apt.status === 'occupied' && "text-slate-400",
                                  apt.status === 'maintenance' && "text-amber-900"
                                )}>
                                  {apt.apartmentNumber}
                                </span>
                              </div>

                              {/* Default Status Text */}
                              <span className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-full transition-opacity group-hover:opacity-0",
                                apt.status === 'available' && "bg-emerald-100 text-emerald-700",
                                apt.status === 'occupied' && "bg-slate-200 text-slate-600",
                                apt.status === 'maintenance' && "bg-amber-100 text-amber-700"
                              )}>
                                {apt.status === 'available' ? 'متاح' : apt.status === 'occupied' ? 'مؤجر' : 'صيانة'}
                              </span>

                              {/* Price Overlay on Hover for Available */}
                              {apt.price > 0 && apt.status === 'available' && (
                                <div className="absolute inset-0 flex items-center justify-center bg-emerald-600 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                  <div className="text-center text-white">
                                    <p className="text-[10px] font-bold opacity-80 mb-0.5">السعر السنوي</p>
                                    <p className="text-sm font-black">{formatCurrency(apt.price)}</p>
                                  </div>
                                </div>
                              )}
                              
                              {/* Occupied Name on Hover */}
                              {apt.status === 'occupied' && (
                                <div className="absolute inset-0 flex items-center justify-center bg-slate-800 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                   <div className="text-center text-white px-2">
                                    <p className="text-[10px] font-bold opacity-80 mb-0.5">مؤجر لـ</p>
                                    <p className="text-xs font-bold truncate max-w-full">
                                      {tenants.find(t => t.id === apt.tenantId)?.name.split(' ')[0] || 'المستأجر'}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Building Modal */}
      {isAddBuildingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إضافة عقار جديد</h3>
              <button onClick={() => setIsAddBuildingModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddBuilding} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">اسم العقار</label>
                <input 
                  type="text" 
                  required 
                  value={buildingForm.name}
                  onChange={(e) => setBuildingForm({...buildingForm, name: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-slate-700">العنوان</label>
                <input 
                  type="text" 
                  required 
                  value={buildingForm.address}
                  onChange={(e) => setBuildingForm({...buildingForm, address: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">عدد الأدوار</label>
                  <input 
                    type="number" 
                    required 
                    value={buildingForm.floors}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBuildingForm({...buildingForm, floors: val});
                      if (buildingForm.isCustomFloorConfig) {
                         const floorsNum = parseInt(val) || 0;
                         const newCounts = Array(floorsNum).fill(buildingForm.apartmentsPerFloor || '4');
                         setBuildingForm(prev => ({ ...prev, floors: val, floorCounts: newCounts }));
                      }
                    }}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-bold text-slate-700">شقق كل دور (افتراضي)</label>
                  <input 
                    type="number" 
                    required={!buildingForm.isCustomFloorConfig}
                    value={buildingForm.apartmentsPerFloor}
                    onChange={(e) => setBuildingForm({...buildingForm, apartmentsPerFloor: e.target.value})}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg">
                <input 
                  type="checkbox" 
                  id="customConfig"
                  checked={buildingForm.isCustomFloorConfig}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const floorsNum = parseInt(buildingForm.floors) || 0;
                    const newCounts = Array(floorsNum).fill(buildingForm.apartmentsPerFloor || '4');
                    setBuildingForm(prev => ({ ...prev, isCustomFloorConfig: checked, floorCounts: newCounts }));
                  }}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <label htmlFor="customConfig" className="text-xs font-bold text-blue-700 cursor-pointer">تخصيص عدد الشقق لكل دور</label>
              </div>

              {buildingForm.isCustomFloorConfig && parseInt(buildingForm.floors) > 0 && (
                <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-100 max-h-48 overflow-y-auto">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">توزيع الشقق على الأدوار:</p>
                  {buildingForm.floorCounts.map((count, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-4">
                      <span className="text-sm text-slate-600">الدور {idx + 1}</span>
                      <input 
                        type="number" 
                        value={count}
                        onChange={(e) => {
                          const newCounts = [...buildingForm.floorCounts];
                          newCounts[idx] = e.target.value;
                          setBuildingForm(prev => ({ ...prev, floorCounts: newCounts }));
                        }}
                        className="w-20 px-3 py-1 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )).reverse()}
                </div>
              )}
              <div className="pt-4 flex gap-3">
                <button type="submit" className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors">إضافة العقار</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apartment Details Modal */}
      {selectedApartment && (
        <ApartmentDetailsModal 
          apartment={selectedApartment}
          building={allBuildings.find(b => b.id === selectedApartment.buildingId)}
          tenants={tenants}
          contracts={contracts}
          maintenanceRequests={maintenanceRequests}
          invoices={invoices}
          onClose={closeApartmentModal}
          onEditPrice={startEditing}
          onAddContract={openAddContractModal}
          isEditing={isEditingApartment}
          editPrice={editApartmentPrice}
          setEditPrice={setEditApartmentPrice}
          onSavePrice={handleSaveApartment}
          onCancelEdit={() => setIsEditingApartment(false)}
        />
      )}

      {/* Add Contract Modal */}
      {isAddContractModalOpen && selectedApartment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إنشاء عقد للوحدة {selectedApartment.apartmentNumber}</h3>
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
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-800">إضافة ساكن جديد</h3>
              <button onClick={() => setIsNewTenantModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleQuickAddTenant} className="p-6 space-y-4">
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
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Map View Modal */}
      {isMapModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">موقع العقار</h3>
                  <p className="text-xs text-slate-500 truncate max-w-[200px] sm:max-w-md">{mapAddress}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a 
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapAddress)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors flex items-center gap-2 text-sm font-bold"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span className="hidden sm:inline">فتح في خرائط جوجل</span>
                </a>
                <button onClick={() => setIsMapModalOpen(false)} className="p-2 hover:bg-white rounded-full transition-colors order-last">
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 relative min-h-[400px]">
              <iframe
                width="100%"
                height="100%"
                frameBorder="0"
                style={{ border: 0 }}
                src={`https://maps.google.com/maps?q=${encodeURIComponent(mapAddress)}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                allowFullScreen
                className="absolute inset-0"
              />
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-400">تعتمد دقة الموقع على العنوان المدخل. في حال عدم دقة الموقع، يرجى مراجعة العنوان في إعدادات العقار.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
