import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./button";
import { HelpCircle, Mail, Bug, BookOpen } from "../icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { cn } from "../lib/utils";
import logger from "../../utils/logger";

interface SupportDropdownProps {
  className?: string;
  trigger?: React.ReactNode;
}

const openExternal = async (url: string) => {
  try {
    const result = await window.electronAPI?.openExternal(url);
    if (!result?.success) {
      logger.error("Failed to open URL", { error: result?.error }, "support");
    }
  } catch (error) {
    logger.error("Error opening URL", { error }, "support");
  }
};

export default function SupportDropdown({ className, trigger }: SupportDropdownProps) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger || (
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "text-foreground/70 hover:text-foreground hover:bg-foreground/10",
              className
            )}
          >
            <HelpCircle size={16} />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => openExternal("https://github.com/andrew009garfield-ctrl/void#readme")}>
          <BookOpen className="me-2 h-4 w-4" />
          {t("support.documentation")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={async () => {
            const result = await window.electronAPI?.openExternal("mailto:andrew009garfield@gmail.com");
            if (!result?.success) {
              openExternal("https://mail.google.com/mail/?view=cm&to=andrew009garfield@gmail.com");
            }
          }}
        >
          <Mail className="me-2 h-4 w-4" />
          {t("support.contactSupport")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openExternal("https://github.com/Void/void/issues")}
        >
          <Bug className="me-2 h-4 w-4" />
          {t("support.submitBug")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
