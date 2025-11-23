import { useApiQuery } from "./use-api";

export function useStoreUser() {
  const { data: user, isLoading, error } = useApiQuery("/users/current", {
    revalidateOnFocus: false,
    revalidateOnMount: true,
    dedupingInterval: 60000,
    shouldRetryOnError: false,
  });
  
  const isUnauthorized = error && (error.message?.includes('401') || error.message?.includes('Unauthorized'));
  console.log("user", user);
  console.log("isUnauthorized", isUnauthorized);

  return {
    user,
    isLoading: isLoading && !isUnauthorized,
    isAuthenticated: !!user && !isUnauthorized,
  };
}