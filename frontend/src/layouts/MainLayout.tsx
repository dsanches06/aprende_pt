import { Outlet } from 'react-router'
import Header from '../components/Header'

function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header />
      <main className="flex w-full flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  )
}

export default MainLayout
