import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import Loader from '../Loader/Loader'
import FirstLoginPasswordChange from '../Auth/FirstLoginPasswordChange'

interface ProtectedRouteProps {
  children: React.ReactNode
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, isLoading, user } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <Loader variant="page" label="Loading" />
  }

  if (!isAuthenticated) {
    // Redirect to login with return path
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (user?.mustChangePassword) {
    return <FirstLoginPasswordChange />
  }

  return <>{children}</>
}

export default ProtectedRoute
