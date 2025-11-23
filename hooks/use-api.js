import useSWR from 'swr';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api-client';

// SWR fetcher function
const fetcher = async (url) => {
  try {
    return await api.get(url);
  } catch (error) {
    // Attach status code to error if available
    const statusCode = error.message?.includes('401') ? 401 : 
                      error.message?.includes('403') ? 403 : 
                      error.message?.includes('404') ? 404 : null;
    
    const enhancedError = new Error(error.message || 'Request failed');
    if (statusCode) {
      enhancedError.status = statusCode;
    }
    throw enhancedError;
  }
};

// API query hook (replaces useConvexQuery)
export const useApiQuery = (endpoint, options = {}) => {
  // Support conditional fetching - if options.condition is false, don't fetch
  const shouldFetch = options.condition !== false && endpoint !== null;
  
  const { data, error, isLoading } = useSWR(
    shouldFetch ? endpoint : null, 
    fetcher, 
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: 5000, // Dedupe requests within 5 seconds
      ...options,
    }
  );

  // Only show toast for non-401 errors (401 is expected when not logged in)
  if (error && error.status !== 401) {
    toast.error(error.message);
  }

  return {
    data,
    isLoading,
    error,
  };
};

// API mutation hook (replaces useConvexMutation)
export const useApiMutation = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const mutate = async (endpoint, method = 'POST', data = null) => {
    setIsLoading(true);
    setError(null);

    try {
      let response;
      if (method === 'POST') {
        response = await api.post(endpoint, data);
      } else if (method === 'PUT') {
        response = await api.put(endpoint, data);
      } else if (method === 'DELETE') {
        response = await api.delete(endpoint);
      }
      return response;
    } catch (err) {
      setError(err);
      toast.error(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return { mutate, isLoading, error };
};

