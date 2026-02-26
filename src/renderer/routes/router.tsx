import { createHashRouter } from 'react-router-dom';
import App from '@/App';
import Home from '@/routes/Home';
import Workspace from '@/routes/Workspace';
import Settings from '@/routes/Settings';

export const router = createHashRouter([
  {
    path: '/',
    element: <App />,
    children: [
      {
        index: true,
        element: <Home />,
      },
      {
        path: 'workspace/:workspaceId',
        element: <Workspace />,
      },
      {
        path: 'settings',
        element: <Settings />,
      },
    ],
  },
]);
