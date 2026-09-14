import { useNavigate } from 'react-router-dom';
import { PenTool } from 'lucide-react';
import { WorkspacePickerCard } from '@/features/organization';
import { brand } from '@/theme/colors';

/**
 * Full-page forced picker -- reached when a user has multiple orgs and no active one yet
 * (or via /workspaces directly). The in-dashboard "Switch workspace" popup (WorkspacePickerPopup,
 * opened from TopNavBar) renders the same WorkspacePickerCard without this page's own
 * branding/background, since it's already inside the app chrome.
 */
export default function WorkspacePickerPage() {
    const navigate = useNavigate();

    return (
        <div
            className="flex min-h-screen items-center justify-center px-6 py-8 md:px-10 lg:px-16"
            style={{ background: 'linear-gradient(135deg, #F2F6F3 0%, #D9E7E0 42%, #EDF2E8 100%)' }}
        >
            <section className="w-full max-w-md mx-auto">
                <div className="rounded-[28px] border border-black/5 bg-white p-9 shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center gap-2 mb-7">
                        <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                            style={{ background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})` }}
                        >
                            <PenTool size={14} color="#FFFFFF" strokeWidth={2} />
                        </div>
                        <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '17px', color: '#181d1a' }}>
                            SciSketch
                        </span>
                    </div>

                    <WorkspacePickerCard onContinue={() => navigate('/dashboard')} />
                </div>
            </section>
        </div>
    );
}
