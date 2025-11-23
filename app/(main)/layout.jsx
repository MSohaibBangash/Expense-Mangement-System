"use client";

import React from "react";
import { useStoreUser } from "@/hooks/use-store-user";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BarLoader } from "react-spinners";

const MainLayout = ({ children }) => {
  const { isLoading, isAuthenticated } = useStoreUser();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/sign-in?redirect=" + encodeURIComponent(window.location.pathname));
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <BarLoader width={"100%"} color="#36d7b7" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return <div className="container mx-auto mt-24 mb-20 px-4">{children}</div>;
};

export default MainLayout;
