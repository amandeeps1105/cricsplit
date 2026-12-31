"use client";

import { useEffect, useState } from "react";
import { BackLink } from "./BackButton";

/** Help's back arrow: to Profile, where Help is; for a visitor who isn't logged in, to the front page (Profile would ask him to log in). */
export function HelpBack() {
  const [href, setHref] = useState("/profile");
  useEffect(() => {
    if (!/(^|; )sb-[^=]+-auth-token/.test(document.cookie)) setHref("/");
  }, []);
  return <BackLink href={href} className="sky-btn" />;
}
