import { useCallback, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { getHealth } from './services/api'
import DashboardPage from './pages/DashboardPage'
import KnowledgeBasePage from './pages/KnowledgeBasePage'
import RagChatPage from './pages/RagChatPage'
import MultiAgentPage from './pages/MultiAgentPage'
import DocumentAnalysisPage from './pages/DocumentAnalysisPage'
import ReportsPage from './pages/ReportsPage'
import EvaluationPage from './pages/EvaluationPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  const [activePage, setActivePage] = useState('dashboard')
  const [health, setHealth] = useState(null)

  const refreshHealth = useCallback(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setHealth({ status: 'degraded', chromadb_chunks: 0, gemini_configured: false }))
  }, [])

  useEffect(() => {
    refreshHealth()
  }, [refreshHealth])

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage health={health} onNavigate={setActivePage} />
      case 'knowledge':
        return <KnowledgeBasePage onHealthRefresh={refreshHealth} />
      case 'chat':
        return <RagChatPage />
      case 'agents':
        return <MultiAgentPage />
      case 'analysis':
        return <DocumentAnalysisPage />
      case 'reports':
        return <ReportsPage />
      case 'evaluation':
        return <EvaluationPage />
      case 'settings':
        return <SettingsPage onHealthRefresh={refreshHealth} />
      default:
        return <DashboardPage health={health} onNavigate={setActivePage} />
    }
  }

  return (
    <Layout activePage={activePage} onNavigate={setActivePage} health={health}>
      {renderPage()}
    </Layout>
  )
}
