import { X, Building2, User, DollarSign, Wrench, Printer, CheckCircle2, FileText, Clock, AlertCircle } from 'lucide-react';
import { cn, formatCurrency, formatDate } from '../lib/utils';
import { handlePrint } from '../lib/pdfService';
import { Apartment, Building, Tenant, Contract, MaintenanceRequest, Invoice } from '../types';

interface ApartmentDetailsModalProps {
  apartment: Apartment;
  building?: Building;
  tenants: Tenant[];
  contracts: Contract[];
  maintenanceRequests: MaintenanceRequest[];
  invoices: Invoice[];
  onClose: () => void;
  onEditPrice: () => void;
  onAddContract: () => void;
  isEditing: boolean;
  editPrice: string;
  setEditPrice: (price: string) => void;
  onSavePrice: () => void;
  onCancelEdit: () => void;
}

export default function ApartmentDetailsModal({
  apartment,
  building,
  tenants,
  contracts,
  maintenanceRequests,
  invoices,
  onClose,
  onEditPrice,
  onAddContract,
  isEditing,
  editPrice,
  setEditPrice,
  onSavePrice,
  onCancelEdit
}: ApartmentDetailsModalProps) {
  
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'in_progress': return <Wrench className="w-4 h-4 text-blue-500" />;
      case 'pending': return <Clock className="w-4 h-4 text-amber-500" />;
      default: return <AlertCircle className="w-4 h-4 text-slate-500" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-lg flex items-center justify-center",
              apartment.status === 'available' ? "bg-emerald-100 text-emerald-600" :
              apartment.status === 'occupied' ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-600"
            )}>
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-800">تفاصيل الوحدة {apartment.apartmentNumber}</h3>
              <p className="text-xs text-slate-500">{building?.name} - الدور {apartment.floorNumber}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-full transition-colors border border-transparent hover:border-slate-200">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto font-sans" dir="rtl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">الحالة الحالية</p>
              <div className="flex items-center gap-2">
                <span className={cn(
                  "w-2 h-2 rounded-full",
                  apartment.status === 'available' ? "bg-emerald-500" :
                  apartment.status === 'occupied' ? "bg-red-500" : "bg-amber-500"
                )} />
                <p className={cn(
                  "font-bold",
                  apartment.status === 'available' ? "text-emerald-600" :
                  apartment.status === 'occupied' ? "text-red-600" : "text-amber-600"
                )}>
                  {apartment.status === 'available' ? 'متاحة للتأجير' : apartment.status === 'occupied' ? 'مؤجرة حالياً' : 'تحت الصيانة'}
                </p>
              </div>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">القيمة الإيجارية السنوية</p>
              {isEditing ? (
                <div className="flex items-center gap-2">
                   <input 
                    type="number" 
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-1 bg-white border border-slate-200 rounded-lg text-sm font-bold text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
              ) : (
                <p className="font-bold text-slate-900 text-lg">{formatCurrency(apartment.price || 25000)}</p>
              )}
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex flex-col justify-center">
              <p className="text-xs text-slate-500 mb-1">العقار</p>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <p className="font-bold text-slate-800 text-sm truncate">{building?.name}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {apartment.status === 'occupied' && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-slate-700 flex items-center border-r-4 border-blue-600 pr-3 font-sans">
                  <User className="w-4 h-4 ml-2 text-blue-600" />
                  بيانات المستأجر الحالي
                </h4>
                <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl">
                  {(() => {
                    const tenant = tenants.find(t => t.id === apartment.tenantId);
                    const contract = contracts.find(c => c.apartmentId === apartment.id && c.status === 'active');
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <p className="text-[10px] text-blue-600 font-bold uppercase mb-1">الاسم الكامل</p>
                          <p className="text-sm font-bold text-slate-900">{tenant?.name || '---'}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{tenant?.phone}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-blue-600 font-bold uppercase mb-1">رقم الهوية</p>
                          <p className="text-sm font-bold text-slate-900">{tenant?.idNumber || '---'}</p>
                        </div>
                        <div className="sm:col-span-2 pt-3 border-t border-blue-100 flex justify-between">
                          <div>
                            <p className="text-[10px] text-blue-600 font-bold mb-1">تاريخ العقد</p>
                            <p className="text-xs font-medium text-slate-700">
                              {formatDate(contract?.startDate || '')} <span className="mx-1 text-slate-300">←</span> {formatDate(contract?.endDate || '')}
                            </p>
                          </div>
                          <div className="text-left font-bold text-blue-700 text-xs self-end">
                            بقيمة {formatCurrency(contract?.annualRent || 0)}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {(() => {
              const apartmentContracts = contracts.filter(c => c.apartmentId === apartment.id).map(c => c.id);
              const apartmentInvoices = invoices.filter(inv => apartmentContracts.includes(inv.contractId) && inv.status !== 'paid');
              
              if (apartmentInvoices.length === 0) return null;

              return (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-700 flex items-center border-r-4 border-red-600 pr-3">
                    <DollarSign className="w-4 h-4 ml-2 text-red-600" />
                    الفواتير المستحقة ({apartmentInvoices.length})
                  </h4>
                  <div className="bg-red-50/30 border border-red-100 rounded-xl overflow-hidden">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-red-50 text-red-700 font-bold">
                        <tr>
                          <th className="px-4 py-2">رقم الفاتورة</th>
                          <th className="px-4 py-2">التاريخ</th>
                          <th className="px-4 py-2">المبلغ</th>
                          <th className="px-4 py-2">الحالة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100">
                        {apartmentInvoices.map(inv => (
                          <tr key={inv.id} className="hover:bg-red-50/50 transition-colors">
                            <td className="px-4 py-2 font-bold">#{inv.id.toUpperCase()}</td>
                            <td className="px-4 py-2">{formatDate(inv.dueDate)}</td>
                            <td className="px-4 py-2 font-bold text-red-600">{formatCurrency(inv.amount)}</td>
                            <td className="px-4 py-2">
                              <span className={cn(
                                "px-2 py-0.5 rounded-full text-[9px] font-bold",
                                inv.status === 'overdue' ? "bg-red-200 text-red-800" : "bg-amber-200 text-amber-800"
                              )}>
                                {inv.status === 'overdue' ? 'متأخرة' : 'قيد الانتظار'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {maintenanceRequests.filter(r => r.apartmentId === apartment.id).length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-r-4 border-amber-600 pr-3">
                  <h4 className="text-sm font-bold text-slate-700 flex items-center">
                    <Wrench className="w-4 h-4 ml-2 text-amber-600" />
                    طلبات الصيانة
                  </h4>
                  {maintenanceRequests.filter(r => r.apartmentId === apartment.id && r.status !== 'completed').length > 0 && (
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100 animate-pulse">
                      يوجد {maintenanceRequests.filter(r => r.apartmentId === apartment.id && r.status !== 'completed').length} طلب معلق
                    </span>
                  )}
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                   {maintenanceRequests
                     .filter(r => r.apartmentId === apartment.id)
                     .sort((a, b) => {
                       // Prioritize non-completed requests
                       if (a.status !== 'completed' && b.status === 'completed') return -1;
                       if (a.status === 'completed' && b.status !== 'completed') return 1;
                       return new Date(b.date).getTime() - new Date(a.date).getTime();
                     })
                     .map(request => (
                       <div key={request.id} className={cn(
                         "flex items-center justify-between p-3 border rounded-xl",
                         request.status === 'completed' ? "bg-slate-50 border-slate-100" : "bg-amber-50/50 border-amber-100"
                       )}>
                           <div className="flex items-center gap-3">
                             {getStatusIcon(request.status)}
                             <div>
                               <p className={cn(
                                 "text-xs font-bold",
                                 request.status === 'completed' ? "text-slate-500" : "text-slate-800"
                               )}>{request.title}</p>
                               <p className="text-[10px] text-slate-500">{formatDate(request.date)}</p>
                             </div>
                           </div>
                           <div className="flex items-center gap-2">
                             <div className={cn(
                               "text-[10px] font-bold px-2 py-1 rounded-lg",
                               request.priority === 'high' ? "bg-red-100 text-red-700" : 
                               request.priority === 'medium' ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
                             )}>
                               {request.priority === 'high' ? 'عالي' : request.priority === 'medium' ? 'متوسط' : 'عادي'}
                             </div>
                             <span className={cn(
                               "text-[9px] font-bold px-2 py-0.5 rounded-full",
                               request.status === 'completed' ? "bg-emerald-100 text-emerald-700" :
                               request.status === 'in_progress' ? "bg-blue-100 text-blue-700" :
                               "bg-amber-100 text-amber-700"
                             )}>
                               {request.status === 'completed' ? 'مكتمل' : request.status === 'in_progress' ? 'قيد العمل' : 'قيد الانتظار'}
                             </span>
                           </div>
                       </div>
                     ))}
                </div>
              </div>
            )}

            {(() => {
              const apartmentContracts = contracts.filter(c => c.apartmentId === apartment.id).map(c => c.id);
              const apartmentInvoicesCount = invoices.filter(inv => apartmentContracts.includes(inv.contractId) && inv.status !== 'paid').length;
              
              return apartment.status === 'available' && 
                apartmentInvoicesCount === 0 &&
                maintenanceRequests.filter(r => r.apartmentId === apartment.id && r.status !== 'completed').length === 0 && (
                <div className="py-8 text-center text-slate-400">
                  <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p className="text-sm font-medium">هذه الوحدة جاهزة للتأجير ولا توجد ملاحظات حالية</p>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3 shrink-0">
          {isEditing ? (
            <>
              <button onClick={onSavePrice} className="flex-1 bg-emerald-600 text-white py-2 rounded-lg font-bold hover:bg-emerald-700 transition-colors shadow-sm shadow-emerald-200">حفظ التعديلات</button>
              <button onClick={onCancelEdit} className="flex-1 bg-white border border-slate-200 text-slate-600 py-2 rounded-lg font-bold hover:bg-slate-50 transition-colors">إلغاء</button>
            </>
          ) : (
            <>
              <button 
                onClick={() => handlePrint()}
                className="flex-1 bg-white border border-slate-200 text-slate-700 py-2 rounded-lg font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4 text-slate-400" />
                طباعة التقرير
              </button>
              {apartment.status === 'available' && (
                <button 
                  onClick={onAddContract}
                  className="flex-1 bg-emerald-600 text-white py-2 rounded-lg font-bold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 shadow-sm shadow-emerald-200"
                >
                  <FileText className="w-4 h-4" />
                  إنشاء عقد
                </button>
              )}
              <button onClick={onEditPrice} className="flex-1 bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700 transition-colors shadow-sm shadow-blue-200">تعديل الوحدة</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
