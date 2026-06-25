import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { addDays, subDays, format, subMonths, differenceInDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { 
  buildings as initialBuildings, 
  apartments as initialApartments, 
  tenants as initialTenants, 
  contracts as initialContracts, 
  invoices as initialInvoices, 
  maintenanceRequests as initialMaintenanceRequests, 
  expenses as initialExpenses, 
  notifications as initialNotifications,
  treasuries as initialTreasuries,
  owners as initialOwners,
  systemSettings as initialSystemSettings,
  defaultNotificationSettings as initialNotificationSettings,
  currentUser as initialUser
} from './data/mockData';
import { Building, Apartment, Tenant, Contract, Invoice, MaintenanceRequest, Expense, Notification, User, Treasury, SystemSettings, NotificationSettings, Owner } from './types';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { onSnapshot, collection, query, setDoc, doc, deleteDoc, updateDoc, getDocs, getDocFromServer } from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface AppContextType {
  buildings: Building[];
  setBuildings: (buildings: Building[]) => Promise<void>;
  apartments: Apartment[];
  setApartments: (apartments: Apartment[]) => Promise<void>;
  tenants: Tenant[];
  setTenants: (tenants: Tenant[]) => Promise<void>;
  contracts: Contract[];
  setContracts: (contracts: Contract[]) => Promise<void>;
  invoices: Invoice[];
  setInvoices: (invoices: Invoice[]) => Promise<void>;
  maintenanceRequests: MaintenanceRequest[];
  setMaintenanceRequests: (requests: MaintenanceRequest[]) => Promise<void>;
  expenses: Expense[];
  setExpenses: (expenses: Expense[]) => Promise<void>;
  owners: Owner[];
  setOwners: (owners: Owner[]) => Promise<void>;
  treasuries: Treasury[];
  setTreasuries: (treasuries: Treasury[]) => Promise<void>;
  notifications: Notification[];
  setNotifications: (notifications: Notification[]) => Promise<void>;
  systemSettings: SystemSettings;
  setSystemSettings: (settings: SystemSettings) => Promise<void>;
  notificationSettings: NotificationSettings;
  setNotificationSettings: (settings: NotificationSettings) => Promise<void>;
  currentUser: User | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  error: string | null;
  setError: (error: string | null) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [buildings, setBuildingsState] = useState<Building[]>(initialBuildings);
  const [apartments, setApartmentsState] = useState<Apartment[]>(initialApartments);
  const [tenants, setTenantsState] = useState<Tenant[]>(initialTenants);
  const [contracts, setContractsState] = useState<Contract[]>(initialContracts);
  const [invoices, setInvoicesState] = useState<Invoice[]>(initialInvoices);
  const [maintenanceRequests, setMaintenanceRequestsState] = useState<MaintenanceRequest[]>(initialMaintenanceRequests);
  const [expenses, setExpensesState] = useState<Expense[]>(initialExpenses);
  const [owners, setOwnersState] = useState<Owner[]>(initialOwners);
  const [treasuries, setTreasuriesState] = useState<Treasury[]>(initialTreasuries);
  const [notifications, setNotificationsState] = useState<Notification[]>(initialNotifications);
  const [systemSettings, setSystemSettingsState] = useState<SystemSettings>(initialSystemSettings);
  const [notificationSettings, setNotificationSettingsState] = useState<NotificationSettings>(initialNotificationSettings);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [error, setAppError] = useState<string | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setCurrentUser({
          id: user.uid,
          name: user.displayName || 'User',
          email: user.email || '',
          role: 'owner'
        });
      } else {
        setCurrentUser(null);
      }
    });
  }, []);

  // Sync with Firestore and Seed if empty
  useEffect(() => {
    if (!firebaseUser) return;

    // Seeding function
    const seedIfEmpty = async (collName: string, initialData: any[]) => {
      try {
        const snapshot = await getDocs(collection(db, collName));
        if (snapshot.empty) {
          console.log(`Seeding ${collName}...`);
          for (const item of initialData) {
            await setDoc(doc(db, collName, item.id), item);
          }
        }
      } catch (err) {
        console.error(`Error seeding ${collName}:`, err);
        // Only report to handleFirestoreError if it's not a quota or network error
        if (err instanceof Error && (err.message.includes('permission') || err.message.includes('denied'))) {
          handleFirestoreError(err, OperationType.WRITE, collName);
        }
      }
    };

    const runSeeding = async () => {
      try {
        await seedIfEmpty('buildings', initialBuildings);
        await seedIfEmpty('apartments', initialApartments);
        await seedIfEmpty('tenants', initialTenants);
        await seedIfEmpty('contracts', initialContracts);
        await seedIfEmpty('invoices', initialInvoices);
        await seedIfEmpty('maintenanceRequests', initialMaintenanceRequests);
        await seedIfEmpty('expenses', initialExpenses);
        await seedIfEmpty('owners', initialOwners);
        await seedIfEmpty('notifications', initialNotifications);
        await seedIfEmpty('treasuries', initialTreasuries);
        
        // Seed settings (single document)
        const sysSnap = await getDocs(collection(db, 'systemSettings'));
        if (sysSnap.empty) {
          await setDoc(doc(db, 'systemSettings', 'current'), initialSystemSettings);
        }
        const notiSnap = await getDocs(collection(db, 'notificationSettings'));
        if (notiSnap.empty) {
          await setDoc(doc(db, 'notificationSettings', 'current'), initialNotificationSettings);
        }
      } catch (err) {
        console.error("Error seeding settings:", err);
        if (err instanceof Error && (err.message.includes('permission') || err.message.includes('denied'))) {
          handleFirestoreError(err, OperationType.WRITE, 'settings');
        }
      }
    };

    runSeeding();

    const unsubscribers = [
      onSnapshot(collection(db, 'buildings'), (s) => setBuildingsState(s.docs.map(d => d.data() as Building))),
      onSnapshot(collection(db, 'apartments'), (s) => setApartmentsState(s.docs.map(d => d.data() as Apartment))),
      onSnapshot(collection(db, 'tenants'), (s) => setTenantsState(s.docs.map(d => d.data() as Tenant))),
      onSnapshot(collection(db, 'contracts'), (s) => setContractsState(s.docs.map(d => d.data() as Contract))),
      onSnapshot(collection(db, 'invoices'), (s) => setInvoicesState(s.docs.map(d => d.data() as Invoice))),
      onSnapshot(collection(db, 'maintenanceRequests'), (s) => setMaintenanceRequestsState(s.docs.map(d => d.data() as MaintenanceRequest))),
      onSnapshot(collection(db, 'expenses'), (s) => setExpensesState(s.docs.map(d => d.data() as Expense))),
      onSnapshot(collection(db, 'owners'), (s) => setOwnersState(s.docs.map(d => d.data() as Owner))),
      onSnapshot(collection(db, 'notifications'), (s) => setNotificationsState(s.docs.map(d => d.data() as Notification))),
      onSnapshot(collection(db, 'treasuries'), (s) => setTreasuriesState(s.docs.map(d => d.data() as Treasury))),
      onSnapshot(doc(db, 'systemSettings', 'current'), (d) => {
        if (d.exists()) setSystemSettingsState(d.data() as SystemSettings);
      }),
      onSnapshot(doc(db, 'notificationSettings', 'current'), (d) => {
        if (d.exists()) setNotificationSettingsState(d.data() as NotificationSettings);
      }),
    ];

    return () => unsubscribers.forEach(unsub => unsub());
  }, [firebaseUser]);

  // Auto-notification logic for contract expiry
  useEffect(() => {
    if (!notificationSettings.contractExpiry || contracts.length === 0 || !firebaseUser) return;

    const checkNotifications = async () => {
      const today = new Date();
      const newNotifications: Notification[] = [];
      const apartmentsMap = new Map<string, Apartment>(apartments.map(a => [a.id, a]));
      const contractsMap = new Map<string, Contract>(contracts.map(c => [c.id, c]));

      // 1. Check Contract Expiries
      if (notificationSettings.contractExpiry) {
        for (const contract of contracts) {
          if (contract.status !== 'active') continue;

          const expiryDate = parseISO(contract.endDate);
          const daysUntilExpiry = differenceInCalendarDays(expiryDate, today);

          if (daysUntilExpiry <= notificationSettings.expiryReminderDays && daysUntilExpiry >= 0) {
            const exists = notifications.some(n => n.type === 'contract_expiry' && n.relatedId === contract.id);
            if (!exists) {
              const apartment = apartmentsMap.get(contract.apartmentId);
              const msg = `العقد الخاص بالشقة ${apartment?.apartmentNumber || ''} ينتهي خلال ${daysUntilExpiry} يوماً.`;
              
              newNotifications.push({
                id: `notif-exp-${Date.now()}-${contract.id}`,
                type: 'contract_expiry',
                title: 'عقد قارب على الانتهاء',
                message: msg,
                date: format(today, 'yyyy-MM-dd'),
                isRead: false,
                relatedId: contract.id
              });
            }
          }
        }
      }

      // 2. Check Rent Due Invoices
      if (notificationSettings.rentDue) {
        for (const invoice of invoices) {
          if (invoice.status !== 'unpaid' && invoice.status !== 'overdue') continue;

          const dueDate = parseISO(invoice.dueDate);
          const daysUntilDue = differenceInCalendarDays(dueDate, today);

          if (daysUntilDue <= notificationSettings.rentDueReminderDays && daysUntilDue >= -1) {
            const exists = notifications.some(n => n.type === 'rent_due' && n.relatedId === invoice.id);
            if (!exists) {
              const contract = contractsMap.get(invoice.contractId);
              const apartment = contract ? apartmentsMap.get(contract.apartmentId) : null;
              const msg = `تستحق فاتورة شقة ${apartment?.apartmentNumber || ''} (${invoice.description}) خلال ${daysUntilDue < 0 ? 'مضى يوم' : daysUntilDue === 0 ? 'اليوم' : daysUntilDue + ' أيام'}.`;
              
              newNotifications.push({
                id: `notif-rent-${Date.now()}-${invoice.id}`,
                type: 'rent_due',
                title: 'موعد استحقاق إيجار',
                message: msg,
                date: format(today, 'yyyy-MM-dd'),
                isRead: false,
                relatedId: invoice.id
              });
            }
          }
        }
      }

      if (newNotifications.length > 0) {
        console.log(`Generating ${newNotifications.length} new notifications`);
        for (const notif of newNotifications) {
          await syncItem('notifications', notif);
        }
      }
    };

    const timer = setTimeout(checkNotifications, 3000);
    return () => clearTimeout(timer);
  }, [contracts, apartments, invoices, notificationSettings, notifications, firebaseUser]);

  const setError = (msg: string | null) => {
    setAppError(msg);
    if (msg) setTimeout(() => setAppError(null), 5000);
  };

  const syncItem = async (collName: string, item: any) => {
    if (!firebaseUser) return;
    try {
      await setDoc(doc(db, collName, item.id), item);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${collName}/${item.id}`);
    }
  };

  const deleteItem = async (collName: string, id: string) => {
    if (!firebaseUser) return;
    try {
      await deleteDoc(doc(db, collName, id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${collName}/${id}`);
    }
  };

  const setBuildings = async (data: Building[]) => {
    const previous = buildings;
    setBuildingsState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('buildings', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('buildings', item);
  };

  const setApartments = async (data: Apartment[]) => {
    const previous = apartments;
    setApartmentsState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('apartments', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('apartments', item);
  };

  const setTenants = async (data: Tenant[]) => {
    const previous = tenants;
    setTenantsState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('tenants', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('tenants', item);
  };

  const setContracts = async (data: Contract[]) => {
    const previous = contracts;
    setContractsState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('contracts', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('contracts', item);
  };

  const setInvoices = async (data: Invoice[]) => {
    const previous = invoices;
    setInvoicesState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('invoices', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('invoices', item);
  };

  const setMaintenanceRequests = async (data: MaintenanceRequest[]) => {
    const previous = maintenanceRequests;
    setMaintenanceRequestsState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('maintenanceRequests', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('maintenanceRequests', item);
  };

  const setExpenses = async (data: Expense[]) => {
    const previous = expenses;
    setExpensesState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('expenses', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('expenses', item);
  };

  const setOwners = async (data: Owner[]) => {
    const previous = owners;
    setOwnersState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('owners', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('owners', item);
  };

  const setTreasuries = async (data: Treasury[]) => {
    const previous = treasuries;
    setTreasuriesState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('treasuries', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('treasuries', item);
  };

  const setNotifications = async (data: Notification[]) => {
    const previous = notifications;
    setNotificationsState(data);
    
    // Deletions
    const deleted = previous.filter(p => !data.find(d => d.id === p.id));
    for (const item of deleted) await deleteItem('notifications', item.id);
    
    // Additions and Updates
    const addedOrChanged = data.filter(item => {
      const prev = previous.find(p => p.id === item.id);
      return !prev || JSON.stringify(item) !== JSON.stringify(prev);
    });
    for (const item of addedOrChanged) await syncItem('notifications', item);
  };


  const setSystemSettings = async (data: SystemSettings) => {
    setSystemSettingsState(data);
    if (!firebaseUser) return;
    try {
      await setDoc(doc(db, 'systemSettings', 'current'), data);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'systemSettings/current');
    }
  };

  const setNotificationSettings = async (data: NotificationSettings) => {
    setNotificationSettingsState(data);
    if (!firebaseUser) return;
    try {
      await setDoc(doc(db, 'notificationSettings', 'current'), data);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'notificationSettings/current');
    }
  };

  return (
    <AppContext.Provider value={{
      buildings, setBuildings,
      apartments, setApartments,
      tenants, setTenants,
      contracts, setContracts,
      invoices, setInvoices,
      maintenanceRequests, setMaintenanceRequests,
      expenses, setExpenses,
      owners, setOwners,
      treasuries, setTreasuries,
      notifications, setNotifications,
      systemSettings, setSystemSettings,
      notificationSettings, setNotificationSettings,
      currentUser, firebaseUser, authReady,
      error, setError
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
