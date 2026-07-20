import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import MikaNavigation from '../mika-navigation'

const ToolsCityPage = React.lazy(() => import('./features/tools-city/ToolsCityPage'))

type AppRoute = 'home' | 'tools-city'

function getRouteFromHash(hash: string): AppRoute {
  const normalized = hash.replace(/^#/, '')
  if (normalized === '/tools-city' || normalized === 'tools-city') return 'tools-city'
  return 'home'
}

function App() {
  const [route, setRoute] = useState<AppRoute>(() => getRouteFromHash(window.location.hash))

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getRouteFromHash(window.location.hash))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const go = useCallback((next: AppRoute) => {
    window.location.hash = next === 'home' ? '#/' : '#/tools-city'
  }, [])

  const content = useMemo(() => {
    if (route === 'tools-city') {
      return (
        <Suspense
          fallback={
            <div className="w-full h-screen flex items-center justify-center bg-slate-950 text-white">
              Loading...
            </div>
          }
        >
          <ToolsCityPage onBack={() => go('home')} />
        </Suspense>
      )
    }

    return <MikaNavigation onEnterToolsCity={() => go('tools-city')} />
  }, [go, route])

  return (
    <div className="App">
      {content}
    </div>
  )
}

export default App
