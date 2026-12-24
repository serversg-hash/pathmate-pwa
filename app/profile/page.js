import PathMateApp from "@/components/PathMateApp";
export const metadata = { title: 'Profile', description: 'Aapka PathMate profile — naam, phone aur trusted contact.', robots: { index: false, follow: false } };
export default function Page(){return <PathMateApp initialScreen="profile"/>}
