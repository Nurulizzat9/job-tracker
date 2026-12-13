"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ComponentProps } from "react";

const inactiveClasses = "rounded-lg text-slate-700 transition-colors hover:bg-slate-100";

export default function NavLink(props: ComponentProps<typeof Link>) {
    const { className = "", ...linkProps } = props;

    return (
        <Suspense fallback={<Link {...linkProps} className={`${inactiveClasses} ${className}`} />}>
            <ActiveNavLink {...props} />
        </Suspense>
    );
}

function ActiveNavLink({
    href,
    className = "",
    children,
    ...props
}: ComponentProps<typeof Link>) {
    const pathname = usePathname();
    const isCurrentPage = pathname === href;
    const isActive = isCurrentPage ||
        (typeof href === "string" && href !== "/" && pathname?.startsWith(`${href}/`));

    return (
        <Link
            {...props}
            href={href}
            aria-current={isCurrentPage ? "page" : undefined}
            className={`${isActive ? "rounded-lg bg-blue-100 text-blue-800 transition-colors" : inactiveClasses} ${className}`}
        >
            {children}
        </Link>
    );
}