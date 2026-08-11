"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { DashboardLayout } from "@/components/dashboard-layout";
import { AgentAvatar } from "@/components/agent-avatar";
import { useI18n } from "@/i18n/provider";
import { 
  Target, 
  Search, 
  Type, 
  ImageIcon, 
  Shield, 
  Send, 
  BarChart3,
  ArrowRight,
  Zap
} from "lucide-react";

const agentIds = ["strategy", "research", "content", "visual", "quality", "publishing", "analytics"];

const agentIcons: Record<string, any> = {
  strategy: Target,
  research: Search,
  content: Type,
  visual: ImageIcon,
  quality: Shield,
  publishing: Send,
  analytics: BarChart3,
};

const agentColors: Record<string, string> = {
  strategy: "text-blue-500",
  research: "text-green-500",
  content: "text-purple-500",
  visual: "text-pink-500",
  quality: "text-amber-500",
  publishing: "text-emerald-500",
  analytics: "text-cyan-500",
};

const agentBgColors: Record<string, string> = {
  strategy: "bg-blue-500/10",
  research: "bg-green-500/10",
  content: "bg-purple-500/10",
  visual: "bg-pink-500/10",
  quality: "bg-amber-500/10",
  publishing: "bg-emerald-500/10",
  analytics: "bg-cyan-500/10",
};

const agentBorderColors: Record<string, string> = {
  strategy: "border-blue-500/20",
  research: "border-green-500/20",
  content: "border-purple-500/20",
  visual: "border-pink-500/20",
  quality: "border-amber-500/20",
  publishing: "border-emerald-500/20",
  analytics: "border-cyan-500/20",
};

const agentAvatars: Record<string, string> = {
  strategy: "strategy-agent-001",
  research: "research-agent-002",
  content: "content-agent-003",
  visual: "visual-agent-004",
  quality: "quality-agent-005",
  publishing: "publishing-agent-006",
  analytics: "analytics-agent-007",
};

export default function AgentsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
    };
    getUser();
  }, [supabase]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t("agents.title")}</h1>
          <p className="text-muted-foreground">{t("agents.subtitle")}</p>
        </div>

        {/* Pipeline Overview */}
        <Card className="bg-gradient-to-r from-zinc-50 to-zinc-100 dark:from-zinc-900 dark:to-zinc-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              {t("agents.pipeline.title")}
            </CardTitle>
            <CardDescription>{t("agents.pipeline.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              {agentIds.slice(0, 5).map((id, i) => (
                <div key={id} className="flex items-center gap-2">
                  <div className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${agentBgColors[id]} ${agentColors[id]}`}>
                    {(() => { const Icon = agentIcons[id]; return <Icon className="h-4 w-4" />; })()}
                    {t(`agents.list.${id}.name`).replace(" Agent", "")}
                  </div>
                  {i < 4 && <ArrowRight className="h-4 w-4 text-muted-foreground" />}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Agent Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {agentIds.map((id, index) => {
            const Icon = agentIcons[id];
            const responsibilities = t(`agents.list.${id}.responsibilities`);
            const respArray = Array.isArray(responsibilities) ? responsibilities : [];
            
            return (
              <Card key={id} className={`border ${agentBorderColors[id]}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-4">
                    <AgentAvatar seed={agentAvatars[id]} size={72} />
                    <div>
                      <CardTitle className="text-base">{t(`agents.list.${id}.name`)}</CardTitle>
                      <Badge variant="secondary" className="text-xs">
                        Agent {index + 1}
                      </Badge>
                    </div>
                  </div>
                  <CardDescription className="mt-2">{t(`agents.list.${id}.description`)}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase">
                      {t("common.description")}
                    </p>
                    <ul className="space-y-1">
                      {respArray.map((resp: string, i: number) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <span className="mt-1 h-1.5 w-1.5 rounded-full bg-muted-foreground/40 flex-shrink-0" />
                          {resp}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Separator />

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="font-medium text-muted-foreground mb-1">{t("common.input")}</p>
                      <p>{t(`agents.list.${id}.input`)}</p>
                    </div>
                    <div>
                      <p className="font-medium text-muted-foreground mb-1">{t("common.output")}</p>
                      <p>{t(`agents.list.${id}.output`)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
