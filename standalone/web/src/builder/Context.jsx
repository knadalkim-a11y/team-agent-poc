import { createContext, useContext } from 'react'
export const Flow = createContext(null)
export const useFlow = () => useContext(Flow)
