import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Project Details | CREWSPARK Freelance",
  description: "View project requirements, submit proposals, and collaborate with clients on CREWSPARK.",
};

export default function ProjectDetailsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
