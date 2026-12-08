import { Navigate, Outlet, RouterProvider, createHashRouter } from 'react-router';
import { TabLayout } from './components/Screen.tsx';
import { ToastProvider, TrainingProvider } from './context/appState.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ExercisesPage } from './pages/ExercisesPage.tsx';
import { ProgressPage } from './pages/ProgressPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { WorkoutFormPage } from './pages/WorkoutFormPage.tsx';
import { WorkoutsPage } from './pages/WorkoutsPage.tsx';

const router = createHashRouter([
  {
    path: '/',
    element: (
      <ToastProvider>
        <TrainingProvider>
          <Outlet />
        </TrainingProvider>
      </ToastProvider>
    ),
    children: [
      {
        element: <TabLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'workouts', element: <WorkoutsPage /> },
          { path: 'exercises', element: <ExercisesPage /> },
          { path: 'progress', element: <ProgressPage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
      { path: 'workout/:id', element: <WorkoutFormPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
