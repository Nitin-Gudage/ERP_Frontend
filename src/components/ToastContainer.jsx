import React from 'react';
import { ToastContainer as ReactToastifyContainer, Slide } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useAppSelector } from '../store/hooks';
import { selectSettings } from '../store/slices/settingsSlice';

export default function ToastContainer() {
  const settings = useAppSelector(selectSettings);
  const theme = settings?.theme === 'dark' ? 'dark' : 'light';

  return (
    <ReactToastifyContainer
      position="bottom-right"
      autoClose={4000}
      hideProgressBar={false}
      newestOnTop
      closeOnClick
      rtl={false}
      pauseOnFocusLoss
      draggable
      pauseOnHover
      limit={5}
      transition={Slide}
      theme={theme}
      toastClassName="rounded-xl text-sm font-medium shadow-lg"
    />
  );
}
