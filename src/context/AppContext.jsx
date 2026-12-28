'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createClient as createSupabaseClient } from '@/lib/supabase/client';
import { makeAuthActions }       from './actions/authActions';
import { makeWorkspaceActions }  from './actions/workspaceActions';
import { makeProjectActions }    from './actions/projectActions';
import { makeInvoiceActions }    from './actions/invoiceActions';
import { makeLabourActions }     from './actions/labourActions';
import { makeClientActions }     from './actions/clientActions';
import { makeSurveyActions }     from './actions/surveyActions';
import { makeQuoteActions }      from './actions/quoteActions';
import { makeDiaryActions }      from './actions/diaryActions';
import { PUBLIC_PREFIXES, PUBLIC_EXACT } from '@/lib/publicRoutes';
import { apiFetch } from '@/lib/apiFetch';
import { isViewing } from '@/lib/viewAsClient';

export const AppContext = createContext(null);

export function AppProvider({ children }) {
  const router   = useRouter();
  const pathname = usePathname();
  const [supabase] = useState(() => createSupabaseClient());

  // ---- Auth state -------------------------------------------------------------
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [collectives, setCollectives] = useState([]);

  // ---- Data state -------------------------------------------------------------
  const [dataReady, setDataReady] = useState(false);
  const [loadError, setLoadError] = useState(null); // 'profile' | 'data': startup could not load
  const [contextSwitching, setContextSwitching] = useState(false);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [labourEntries, setLabourEntries] = useState([]);
  const [clients, setClients] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [quoteEntries, setQuoteEntries] = useState([]);
  const [quoteSections, setQuoteSections] = useState([]);
  const [projectRooms, setProjectRooms] = useState([]);

  // ---- Survey state (keyed by survey_id) -------------------------------------
  const [surveys, setSurveys] = useState([]);
  const [surveyMediaBySurvey, setSurveyMediaBySurvey] = useState({});
  const [surveyEntriesBySurvey, setSurveyEntriesBySurvey] = useState({});
  const [surveyLayoutsBySurvey, setSurveyLayoutsBySurvey] = useState({});
  const [surveyDrawingsBySurvey, setSurveyDrawingsBySurvey] = useState({});
  const [surveyItemsBySurvey, setSurveyItemsBySurvey] = useState({});

  // ---- Diary (keyed by project_id, loaded on demand) -------------------------
  const [diaryEntriesByProject, setDiaryEntriesByProject] = useState({});

  // ---- Derived ----------------------------------------------------------------
  const isSuperAdmin        = currentUser?.role === 'superadmin';
  const activeCollectiveId  = isSuperAdmin ? null : currentUser?.active_collective_id ?? null;
  const effectiveEntityId   = activeCollectiveId;
  const uid                 = currentUser?.id;

  const visibleProjects = (!isSuperAdmin && uid && !activeCollectiveId)
    ? projects.filter(p => (p.members || []).includes(uid) || p.owner_id === uid)
    : projects;

  const visibleQuotes = (!isSuperAdmin && uid && !activeCollectiveId)
    ? quotes.filter(q => q.owner_id === uid || (q.shared_with || []).includes(uid))
    : quotes;

  // ---- Route guard ------------------------------------------------------------
  useEffect(() => {
    if (loading || loadError === 'profile') return;
    if (!currentUser) {
      const isPublic = PUBLIC_EXACT.includes(pathname) || PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix));
      if (!isPublic) router.replace('/login');
      return;
    }
    // The superadmin viewing a user must not be sent to change that user's password
    if (currentUser.must_change_password && !isViewing() && pathname !== '/change-password') {
      router.replace('/change-password');
    }
  }, [loading, loadError, currentUser, pathname]);

  // ---- Profile fetch ----------------------------------------------------------
  const fetchProfile = async () => {
    const res = await apiFetch('/api/auth/profile?');
    if (res.status === 401) return null;
    if (!res.ok) throw new Error(`profile ${res.status}`);
    const { profile, collectives: c } = await res.json();
    if (c) setCollectives(c);
    return profile || null;
  };

  // ---- Data refresh -----------------------------------------------------------
  const refreshSupabaseData = async (userOverride) => {
    const user = userOverride || currentUser;
    if (!user) return;
    setLoadError(null);
    // Only the first load blocks the app; a failed refresh keeps what is on screen.
    const failed = () => setLoadError('data');

    try {
      // The superadmin only administers: no product screen is theirs (apart from "view as user")
      if (user.role === 'superadmin') {
        const path = window.location.pathname;
        // Public pages stay theirs: a tradesperson page, a portal preview, a password change
        if (!PUBLIC_EXACT.includes(path) && !PUBLIC_PREFIXES.some(p => path.startsWith(p))) window.location.replace('/superadmin');
        return setDataReady(true);
      }

      const entityRes = await apiFetch('/api/entity/data', { quiet: true, cache: 'no-store' });
      if (entityRes.ok) {
        const d = await entityRes.json();
        setUsers(d.users);
        setProjects(d.projects);
        setInvoices(d.invoices);
        setLabourEntries(d.labourEntries);
        setClients(d.clients);
        setQuotes(d.quotes);
        setQuoteEntries(d.quoteEntries);
        setQuoteSections(d.quoteSections || []);
        setSurveys(d.surveys || []);
        setProjectRooms(d.projectRooms || []);
        setDataReady(true);
      } else failed();
    } catch (err) {
      console.error('refreshSupabaseData error:', err);
      failed();
    }
  };

  // ---- Auth init useEffect ----------------------------------------------------
  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const profile = await fetchProfile();
          if (profile === null) {
            // While viewing, a global sign-out would log the user out of their own devices
            await supabase.auth.signOut(isViewing() ? { scope: 'local' } : undefined);
            setLoading(false);
            return;
          }
          if (profile.deleted_at) {
            // While viewing, a global sign-out would log the user out of their own devices
            await supabase.auth.signOut(isViewing() ? { scope: 'local' } : undefined);
            setLoading(false);
            return;
          }

          const user = {
            id: session.user.id,
            email: session.user.email,
            display_name: profile?.display_name || session.user.email,
            role: profile?.role || 'user',
            active_collective_id: profile?.active_collective_id || null,
            must_change_password: profile?.must_change_password ?? false,
            is_subscription_premium: profile?.is_subscription_premium ?? false,
            subscription_tier: profile?.subscription_tier ?? 'free',
            trial_ends_at: profile?.trial_ends_at ?? null,
            subscription_grace_until: profile?.subscription_grace_until ?? null,
            default_tax_percent: profile?.default_tax_percent ?? 27,
            locale:   profile?.locale   || null,
            currency: profile?.currency || null,
          };
          setCurrentUser(user);

          // Sync locale preference to cookie so next-intl picks it up.
          // Also clear any stale Secure variant left by a previous bad deploy —
          // if both a Secure and a non-Secure NEXT_LOCALE cookie exist the
          // middleware reads the wrong one and always falls back to Hungarian.
          if (typeof document !== 'undefined') {
            document.cookie = `NEXT_LOCALE=;path=/;max-age=0;SameSite=Lax;Secure`;
            if (profile?.locale) {
              document.cookie = `NEXT_LOCALE=${profile.locale};path=/;max-age=31536000;SameSite=Lax`;
            }
          }
          await refreshSupabaseData(user);

          const welcomeKey = `okosszaki_welcomed_${user.id}`;
          const alreadyWelcomed = typeof localStorage !== 'undefined' && localStorage.getItem(welcomeKey);
          const isNew = !alreadyWelcomed
            && profile?.created_at
            && (Date.now() - new Date(profile.created_at).getTime()) < 2 * 60 * 1000;
          if (isNew) setShowWelcome(true);
        }
      } catch (err) {
        console.error('Init error:', err);
        setLoadError('profile');
      }
      setLoading(false);
    }

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        setCurrentUser(null);
      } else if (event === 'PASSWORD_RECOVERY') {
        router.push('/change-password');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // ---- Audit helpers ----------------------------------------------------------
  const auditLog = (action, extras = {}) => {
    const device = typeof window !== 'undefined' ? (window.innerWidth < 768 ? 'mobile' : 'desktop') : 'unknown';
    const details = { workspace_id: activeCollectiveId || null, device, ...(extras.details || {}) };
    apiFetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extras, details }) }).catch(() => {});
  };

  // ---- Action factories -------------------------------------------------------

  const { login, loginWithOAuth, registerWithEmail, resetPasswordEmail, logout, changePassword } =
    makeAuthActions({ supabase, router, fetchProfile, refreshSupabaseData, setCurrentUser, setLoading, currentUser });

  const { setActiveContext } =
    makeWorkspaceActions({ setCurrentUser, setContextSwitching, refreshSupabaseData });

  const { createProject, updateProject, updateProjectMembers, closeProject, reopenProject, setProjectStatus, deleteProject, createProjectRoom, updateProjectRoom, deleteProjectRoom, syncRoomsFromQuote } =
    makeProjectActions({ projects, invoices, labourEntries, projectRooms, setProjects, setInvoices, setLabourEntries, setProjectRooms, uid, isEffectiveSuperAdmin: isSuperAdmin, collectives, effectiveEntityId, effectiveUser: currentUser });

  const { uploadInvoiceImage, createInvoice, updateInvoice, deleteInvoice } =
    makeInvoiceActions({ invoices, projects, setInvoices, uid, isEffectiveSuperAdmin: isSuperAdmin, collectives, effectiveUser: currentUser, supabase });

  const { createLabourEntry, updateLabourEntry, deleteLabourEntry } =
    makeLabourActions({ labourEntries, projects, setLabourEntries, uid, isEffectiveSuperAdmin: isSuperAdmin, collectives, effectiveUser: currentUser });

  const { createClient, updateClient, deleteClient } =
    makeClientActions({ clients, setClients, uid, isEffectiveSuperAdmin: isSuperAdmin });

  const { createSurvey, cacheSurvey, updateSurvey, deleteSurvey, fetchSurveyMedia, uploadSurveyMedia, deleteSurveyMedia, createSurveyEntry, updateSurveyEntry, deleteSurveyEntry, createSurveyItem, updateSurveyItem, deleteSurveyItem, reviewSuggestion, generateSurveyEntryItems, createSurveyDrawing, deleteSurveyDrawing } =
    makeSurveyActions({ surveys, surveyEntriesBySurvey, surveyDrawingsBySurvey, surveyItemsBySurvey, setSurveys, setSurveyMediaBySurvey, setSurveyEntriesBySurvey, setSurveyLayoutsBySurvey, setSurveyDrawingsBySurvey, setSurveyItemsBySurvey, uid, isEffectiveSuperAdmin: isSuperAdmin, collectives, effectiveUser: currentUser, activeCollectiveId });

  const { createQuote, updateQuote, updateQuoteStatus, deleteQuote, cacheQuote, shareQuoteWith, unshareQuoteWith, createQuoteSection, updateQuoteSection, deleteQuoteSection, createQuoteEntry, updateQuoteEntry, deleteQuoteEntry, convertQuoteToProject } =
    makeQuoteActions({ quotes, quoteEntries, quoteSections, users, setQuotes, setQuoteEntries, setQuoteSections, setProjects, uid, isEffectiveSuperAdmin: isSuperAdmin, collectives, effectiveUser: currentUser, activeCollectiveId, supabase });

  const { fetchDiaryEntries, createDiaryEntry, updateDiaryEntry, deleteDiaryEntry, deleteDiaryPhoto, uploadDiaryPhotos } =
    makeDiaryActions({ diaryEntriesByProject, projects, setDiaryEntriesByProject, uid, isEffectiveSuperAdmin: isSuperAdmin, collectives, effectiveUser: currentUser });

  // ---- Context value ----------------------------------------------------------
  return (
    <AppContext.Provider
      value={{
        // Auth
        currentUser,
        isSuperAdmin,
        isEffectiveSuperAdmin: isSuperAdmin,
        effectiveEntityId,
        activeCollectiveId,
        loading,
        dataReady,
        loadError,
        contextSwitching,
        showWelcome,
        dismissWelcome: () => {
          setShowWelcome(false);
          const uid = currentUser?.id;
          if (uid && typeof localStorage !== 'undefined') {
            localStorage.setItem(`okosszaki_welcomed_${uid}`, '1');
          }
        },
        userCurrency: currentUser?.currency || 'HUF',
        // Collectives & context switcher
        collectives,
        effectiveCollectives: collectives,
        setActiveContext,
        // Data
        users,
        projects: visibleProjects,
        invoices,
        labourEntries,
        clients,
        quotes: visibleQuotes,
        quoteEntries,
        // Auth actions
        login,
        loginWithOAuth,
        registerWithEmail,
        resetPasswordEmail,
        logout,
        changePassword,
        // Invoice
        uploadInvoiceImage,
        createInvoice,
        updateInvoice,
        deleteInvoice,
        // Labour
        createLabourEntry,
        updateLabourEntry,
        deleteLabourEntry,
        // Projects
        createProject,
        updateProject,
        closeProject,
        reopenProject,
        setProjectStatus,
        updateProjectMembers,
        deleteProject,
        // Clients
        createClient,
        updateClient,
        deleteClient,
        // Quotes
        createQuote,
        updateQuote,
        updateQuoteStatus,
        deleteQuote,
        shareQuoteWith,
        unshareQuoteWith,
        // Quote entries
        createQuoteEntry,
        updateQuoteEntry,
        deleteQuoteEntry,
        convertQuoteToProject,
        // Quote sections
        quoteSections,
        createQuoteSection,
        updateQuoteSection,
        deleteQuoteSection,
        // Surveys
        surveys,
        surveyMediaBySurvey,
        surveyEntriesBySurvey,
        surveyLayoutsBySurvey,
        surveyDrawingsBySurvey,
        surveyItemsBySurvey,
        createSurveyDrawing,
        deleteSurveyDrawing,
        cacheSurvey,
        cacheQuote,
        createSurvey,
        updateSurvey,
        deleteSurvey,
        fetchSurveyMedia,
        uploadSurveyMedia,
        deleteSurveyMedia,
        createSurveyEntry,
        updateSurveyEntry,
        deleteSurveyEntry,
        createSurveyItem,
        updateSurveyItem,
        reviewSuggestion,
        deleteSurveyItem,
        generateSurveyEntryItems,
        // Project rooms
        projectRooms,
        createProjectRoom,
        updateProjectRoom,
        deleteProjectRoom,
        syncRoomsFromQuote,
        // Diary
        diaryEntriesByProject,
        fetchDiaryEntries,
        createDiaryEntry,
        updateDiaryEntry,
        deleteDiaryEntry,
        deleteDiaryPhoto,
        uploadDiaryPhotos,
        // Misc
        auditLog,
        refreshSupabaseData,
        refreshCollectives: fetchProfile,
        updateDisplayName: (name) => setCurrentUser(prev => prev ? { ...prev, display_name: name } : prev),
        refreshCurrentUser: async () => {
          try {
            const profile = await fetchProfile();
            if (!profile) return;
            setCurrentUser(prev => prev ? {
              ...prev,
              is_subscription_premium:  profile.is_subscription_premium ?? false,
              subscription_tier:        profile.subscription_tier ?? 'free',
              trial_ends_at:            profile.trial_ends_at ?? null,
              subscription_grace_until: profile.subscription_grace_until ?? null,
              display_name:             profile.display_name || prev.display_name,
              must_change_password:     profile.must_change_password ?? false,
              locale:                   profile.locale   || prev.locale,
              currency:                 profile.currency || prev.currency,
            } : prev);
          } catch (err) {
            console.error('refreshCurrentUser error:', err);
          }
        },
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
}
