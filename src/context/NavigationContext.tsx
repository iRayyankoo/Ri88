"use client";
import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { useSession } from 'next-auth/react';

export type UserRole = 'visitor' | 'user' | 'admin';

interface NavigationContextType {
    isLoggedIn: boolean;
    setIsLoggedIn: (status: boolean) => void;
    userRole: UserRole;
    setUserRole: (role: UserRole) => void;
    currentView: string;
    setCurrentView: (view: string) => void;
    activeToolId: string | null;
    activeDbTool: Record<string, unknown> | null;
    launchTool: (toolId: string, dbTool?: Record<string, unknown> | null) => void;
    isSidebarOpen: boolean;
    setIsSidebarOpen: (isOpen: boolean) => void;
    openToolsInModal: boolean;
    setOpenToolsInModal: (enabled: boolean) => void;
    showToolPopup: boolean;
    setShowToolPopup: (show: boolean) => void;
    isSidebarCollapsed: boolean;
    setIsSidebarCollapsed: (isCollapsed: boolean) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const NavigationProvider = ({ children }: { children: ReactNode }) => {
    const { data: session, status } = useSession();
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [userRole, setUserRoleState] = useState<UserRole>('visitor');

    const setUserRole = (role: UserRole) => {
        setUserRoleState(role);
    };

    const [currentView, setCurrentView] = useState('landing');
    const [activeToolId, setActiveToolId] = useState<string | null>(null);
    const [activeDbTool, setActiveDbTool] = useState<Record<string, unknown> | null>(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [openToolsInModal, setOpenToolsInModal] = useState(false);
    const [showToolPopup, setShowToolPopup] = useState(false);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

    // Sync role directly from the session — no localStorage override
    useEffect(() => {
        if (status === 'loading') return;

        if (status === 'authenticated') {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            if (!isLoggedIn) setIsLoggedIn(true);
            const role = (session?.user?.role?.toLowerCase() as UserRole) || 'user';
            setUserRoleState(role);
        } else if (status === 'unauthenticated') {
            if (isLoggedIn) setIsLoggedIn(false);
            setUserRoleState('visitor');
        }
    }, [status, session?.user?.role, isLoggedIn]);

    const launchTool = (toolId: string, dbTool?: Record<string, unknown> | null) => {
        setActiveToolId(toolId);
        setActiveDbTool(dbTool || null);
        setShowToolPopup(true);
    };

    // Redirect legacy /?tool=<slug> links cleanly to /tools/<slug> (never open popup on /tools/*)
    useEffect(() => {
        if (typeof window !== 'undefined' && window.location.pathname === '/') {
            const params = new URLSearchParams(window.location.search);
            const toolParam = params.get('tool');
            if (toolParam && /^[a-z0-9-]+$/i.test(toolParam)) {
                window.location.replace(`/tools/${encodeURIComponent(toolParam.toLowerCase())}`);
            }
        }
    }, []);

    return (
        <NavigationContext.Provider value={{
            isLoggedIn,
            setIsLoggedIn,
            userRole,
            setUserRole,
            currentView,
            setCurrentView,
            activeToolId,
            activeDbTool,
            launchTool,
            isSidebarOpen,
            setIsSidebarOpen,
            openToolsInModal,
            setOpenToolsInModal,
            showToolPopup,
            setShowToolPopup,
            isSidebarCollapsed,
            setIsSidebarCollapsed
        }}>
            {children}
        </NavigationContext.Provider>
    );
};

export const useNavigation = () => {
    const context = useContext(NavigationContext);
    if (!context) {
        throw new Error('useNavigation must be used within a NavigationProvider');
    }
    return context;
};
