import axios from 'axios'

const SERVER = import.meta.env.VITE_SERVER_URL || 'http://localhost:4000'

export const auth = (email) => axios.post(`${SERVER}/auth`, { email }).then(r => r.data)
export const listStocks = () => axios.get(`${SERVER}/stocks`).then(r => r.data)
export const getStocksInfo = () => axios.get(`${SERVER}/stocks/info`).then(r => r.data)
export const getHistory = (ticker) => axios.get(`${SERVER}/history/${ticker}`).then(r => r.data)
export const getForecast = (ticker) => axios.get(`${SERVER}/forecast/${ticker}`).then(r => r.data)
export const SERVER_URL = SERVER
