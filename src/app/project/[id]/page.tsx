"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

// Redirect project/[id] to /crm with project selected
export default function ProjectRedirect() {
  const params = useParams();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/crm?project=${params.id}`);
  }, []);
  return null;
}
