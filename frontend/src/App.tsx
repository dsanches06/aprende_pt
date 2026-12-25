import { BrowserRouter, Route, Routes } from 'react-router'
import { AuthProvider } from './context/AuthContext'
import MainLayout from './layouts/MainLayout'
import AboutPage from './pages/AboutPage'
import HomePage from './pages/HomePage'
import LibraryPage from './pages/LibraryPage'
import StudyPlansPage from './pages/StudyPlansPage'
import TeacherDashboardPage from './pages/TeacherDashboardPage'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<MainLayout />}>
            <Route index element={<HomePage />} />
            <Route path="sobre" element={<AboutPage />} />
            <Route path="biblioteca" element={<LibraryPage />} />
            <Route path="professor" element={<TeacherDashboardPage />} />
            <Route
              path="professor/planos-de-estudo"
              element={<StudyPlansPage />}
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
