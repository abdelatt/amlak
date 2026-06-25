import React, { useState } from 'react';
import { useApp } from '../AppContext';
import { Save, Building2, Globe, Percent, Coins, Bell, Shield, CheckCircle2 } from 'lucide-react';
import { cn } from '../lib/utils';

export default function Settings() {
  const { systemSettings, setSystemSettings, notificationSettings, setNotificationSettings } = useApp();
  const [localSystemSettings, setLocalSystemSettings] = useState(systemSettings);
  const [localNotificationSettings, setLocalNotificationSettings] = useState(notificationSettings);
  const [activeSegment, setActiveSegment] = useState<'company' | 'notifications'>('company');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'success'>('idle');

  const handleSystemChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setLocalSystemSettings(prev => ({
      ...prev,
      [name]: name === 'vatRate' ? parseFloat(value) : value
    }));
  };

  const handleNotificationChange = (name: keyof typeof localNotificationSettings, value: any) => {
    setLocalNotificationSettings(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSave = async () => {
    setSaveStatus('saving');
    try {
      await Promise.all([
        setSystemSettings(localSystemSettings),
        setNotificationSettings(localNotificationSettings)
      ]);
      setSaveStatus('success');
      setTimeout(() => setSaveStatus('idle'), 3000);
    } catch (err) {
      console.error("Failed to save settings:", err);
      setSaveStatus('idle');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">إعدادات النظام</h2>
          <p className="text-slate-500 text-sm mt-1">إدارة معلومات المنشأة والتنبيهات والضرائب</p>
        </div>
        <button 
          onClick={handleSave}
          disabled={saveStatus === 'saving'}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center shadow-sm",
            saveStatus === 'success' ? "bg-emerald-600 text-white" : "bg-blue-600 text-white hover:bg-blue-700"
          )}
        >
          {saveStatus === 'saving' ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin ml-2" />
          ) : saveStatus === 'success' ? (
            <CheckCircle2 className="w-4 h-4 ml-2" />
          ) : (
            <Save className="w-4 h-4 ml-2" />
          )}
          {saveStatus === 'saving' ? 'جاري الحفظ...' : 
           saveStatus === 'success' ? 'تم الحفظ بنجاح' : 'حفظ التغييرات'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* Navigation Sidebar */}
        <div className="md:col-span-1 space-y-2">
          <button 
            onClick={() => setActiveSegment('company')}
            className={cn(
              "w-full flex items-center px-4 py-3 rounded-xl text-sm font-bold transition-all",
              activeSegment === 'company' 
                ? "bg-blue-50 text-blue-700 border border-blue-100" 
                : "text-slate-600 hover:bg-slate-100 border border-transparent"
            )}
          >
            <Building2 className="w-4 h-4 ml-3" />
            معلومات الشركة
          </button>
          <button 
            onClick={() => setActiveSegment('notifications')}
            className={cn(
              "w-full flex items-center px-4 py-3 rounded-xl text-sm font-bold transition-all",
              activeSegment === 'notifications' 
                ? "bg-blue-50 text-blue-700 border border-blue-100" 
                : "text-slate-600 hover:bg-slate-100 border border-transparent"
            )}
          >
            <Bell className="w-4 h-4 ml-3" />
            تنبيهات العقود والإيجار
          </button>
        </div>

        {/* Settings Form */}
        <div className="md:col-span-3 space-y-6">
          {activeSegment === 'company' && (
            <div className="animate-in fade-in slide-in-from-left-4 duration-300">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                <h3 className="text-lg font-bold text-slate-800 border-b border-slate-100 pb-4">معلومات الشركة</h3>
                
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">اسم الشركة</label>
                    <input 
                      type="text" 
                      name="companyName"
                      value={localSystemSettings.companyName}
                      onChange={handleSystemChange}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700">العملة</label>
                      <select 
                        name="currency"
                        value={localSystemSettings.currency}
                        onChange={handleSystemChange}
                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      >
                        <option value="SAR">ريال سعودي (SAR)</option>
                        <option value="USD">دولار أمريكي (USD)</option>
                        <option value="AED">درهم إماراتي (AED)</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700">نسبة ضريبة القيمة المضافة (%)</label>
                      <input 
                        type="number" 
                        name="vatRate"
                        value={localSystemSettings.vatRate}
                        onChange={handleSystemChange}
                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">رقم الضريبة</label>
                    <input 
                      type="text" 
                      name="vatNumber"
                      value={localSystemSettings.vatNumber}
                      onChange={handleSystemChange}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSegment === 'notifications' && (
            <div className="animate-in fade-in slide-in-from-left-4 duration-300">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                <h3 className="text-lg font-bold text-slate-800 border-b border-slate-100 pb-4">إعدادات التنبيهات</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100 transition-colors">
                    <div>
                      <p className="text-sm font-bold text-slate-800">تنبيهات انتهاء العقود</p>
                      <p className="text-xs text-slate-500 mt-0.5">إرسال تنبيهات تلقائية عندما يقترب العقد من الانتهاء</p>
                    </div>
                    <button 
                      onClick={() => handleNotificationChange('contractExpiry', !localNotificationSettings.contractExpiry)}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                        localNotificationSettings.contractExpiry ? "bg-blue-600" : "bg-slate-300"
                      )}
                    >
                      <span className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                        localNotificationSettings.contractExpiry ? "translate-x-1" : "translate-x-6"
                      )} />
                    </button>
                  </div>

                  {localNotificationSettings.contractExpiry && (
                    <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl space-y-3 animate-in fade-in duration-300">
                      <label className="text-sm font-bold text-blue-900">فترة التذكير قبل الانتهاء (يوم)</label>
                      <div className="flex items-center gap-4">
                        <input 
                          type="range" 
                          min="7" 
                          max="120" 
                          step="1"
                          value={localNotificationSettings.expiryReminderDays}
                          onChange={(e) => handleNotificationChange('expiryReminderDays', parseInt(e.target.value))}
                          className="flex-1 accent-blue-600"
                        />
                        <div className="w-16 h-10 bg-white border border-blue-200 rounded-lg flex items-center justify-center font-bold text-blue-700">
                          {localNotificationSettings.expiryReminderDays}
                        </div>
                      </div>
                      <p className="text-[10px] text-blue-600">سيقوم النظام بإرسال إشعار للوحة التحكم بمجرد بقاء {localNotificationSettings.expiryReminderDays} يوماً على تاريخ انتهاء أي عقد نشط.</p>
                    </div>
                  )}

                  <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100 transition-colors">
                    <div>
                      <p className="text-sm font-bold text-slate-800">تنبيهات سداد الإيجار</p>
                      <p className="text-xs text-slate-500 mt-0.5">تذكير الساكن بموعد السداد القادم</p>
                    </div>
                    <button 
                      onClick={() => handleNotificationChange('rentDue', !localNotificationSettings.rentDue)}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                        localNotificationSettings.rentDue ? "bg-blue-600" : "bg-slate-300"
                      )}
                    >
                      <span className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                        localNotificationSettings.rentDue ? "translate-x-1" : "translate-x-6"
                      )} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
