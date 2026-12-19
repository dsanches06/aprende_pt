import { Outlet } from 'react-router'
import FeatureWave from '../components/FeatureWave'
import Sidebar from '../components/Sidebar'

function MainLayout() {
  return (
    <div className="relative flex min-h-screen w-full bg-white">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col pb-[30px]">
        <Outlet />
      </main>
      <div className="absolute inset-x-0 bottom-0">
        <FeatureWave />
      </div>
    </div>
  )
}

export default MainLayout
