import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import SupportNotice from './components/SupportNotice'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><BrowserRouter><SupportNotice><App /></SupportNotice></BrowserRouter></React.StrictMode>,
)
