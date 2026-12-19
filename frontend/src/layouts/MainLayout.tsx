import { Outlet } from 'react-router'
import FeatureWave from '../components/FeatureWave'
import Sidebar from '../components/Sidebar'

function MainLayout() {
  return (
    <div className="flex min-h-screen w-full bg-white">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <Outlet />
        <FeatureWave />
      </main>
    </div>
  )
}

export default MainLayout
