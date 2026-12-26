'use client';

import { createContext } from 'react';

// Set where a form is opened in place (no page change): what the URL would have carried, and how to close
export const CreateParams = createContext(null);
// Set by the dashboard: open the form for a ".../uj" path without leaving
export const OpenCreate = createContext(null);
