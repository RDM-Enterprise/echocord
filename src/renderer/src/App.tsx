import React from 'react'
import { useServerStore } from './store/useServerStore'
import { WelcomeScreen } from './components/WelcomeScreen'
import { ChannelSidebar } from './components/ChannelSidebar'
import { ChatArea } from './components/ChatArea'
import { MemberList } from './components/MemberList'
import { SettingsModal } from './components/SettingsModal'
import { UpdateBanner } from './components/UpdateBanner'
import { X } from 'lucide-react'

const App: React.FC = () => {
  const { connectionStatus, statusNotice, setStatusNotice } = useServerStore()

  return (
    <div className="h-screen w-screen flex flex-col bg-discord-dark text-discord-text overflow-hidden">
      <UpdateBanner />
      {statusNotice && (
        <div className="bg-amber-500/20 border-b border-amber-500/30 text-amber-200 text-xs px-4 py-1.5 flex items-center justify-between shrink-0">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="p-0.5 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        {connectionStatus === 'connected' ? (
          <>
            <ChannelSidebar />
            <ChatArea />
            <MemberList />
          </>
        ) : (
          <WelcomeScreen />
        )}
      </div>

      <SettingsModal />
    </div>
  )
}

export default App
