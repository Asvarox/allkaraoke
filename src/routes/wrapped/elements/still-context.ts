import { createContext, useContext } from 'react';

/** Everything in its final place at once, for reduced motion and screenshots */
export const StillContext = createContext(true);
export const useStill = () => useContext(StillContext);
