import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import apiClient from "@/lib/api-client";

/**
 * Hook to fetch and cache the list of enrolled course IDs for the current user.
 */
export function useEnrollment() {
    const { data: session, status: sessionStatus } = useSession();

    return useQuery({
        queryKey: ['enrolled-courses', session?.user?.id],
        queryFn: async () => {
            if (!session?.user) return [];

            try {
                const response = await apiClient.get('/orders');
                const orders = Array.isArray(response.data) ? response.data : (response.data?.data?.orders || response.data?.orders || []);
                if (orders && Array.isArray(orders)) {
                    const enrolledCourseIds = orders
                        .filter((order: any) => order.status === 'paid')
                        .flatMap((order: any) => (order.items || []).flatMap((item: any) => {
                            const course = item.courseId;
                            if (!course) return [];
                            const ids = [course._id?.toString() || course.toString()];
                            if (course.isBundleEnabled && Array.isArray(course.bundleCourses)) {
                                course.bundleCourses.forEach((bc: any) => {
                                    const bcId = bc._id || bc;
                                    if (bcId) ids.push(bcId.toString());
                                });
                            }
                            return ids;
                        }))
                        .filter(Boolean);
                    
                    return Array.from(new Set(enrolledCourseIds)) as string[];
                }
                return [];
            } catch (err) {
                console.error("useEnrollment: Failed to fetch enrolled courses", err);
                return [];
            }
        },
        staleTime: 1000 * 60 * 5, // 5 minutes
        enabled: sessionStatus === 'authenticated',
    });
}
