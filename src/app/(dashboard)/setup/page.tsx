"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DashboardLayout } from "@/components/dashboard-layout";
import { toast } from "sonner";
import { Database, Check, X, Loader2, RefreshCw } from "lucide-react";

interface TableStatus {
  name: string;
  exists: boolean;
  error?: string;
}

export default function SetupPage() {
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [tables, setTables] = useState<TableStatus[]>([]);
  const [bucketExists, setBucketExists] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const requiredTables = [
    "brands",
    "posts",
    "channels",
    "sources",
    "credits",
    "credit_transactions",
    "api_providers",
    "scheduled_posts",
    "notifications",
  ];

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setUser(user);
    };
    getUser();
  }, [supabase]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const checkSetup = async () => {
    setChecking(true);
    try {
      // Check tables
      const tableResults: TableStatus[] = [];
      for (const table of requiredTables) {
        try {
          const { error } = await supabase.from(table).select("*").limit(1);
          tableResults.push({
            name: table,
            exists: !error,
            error: error?.message,
          });
        } catch {
          tableResults.push({ name: table, exists: false });
        }
      }
      setTables(tableResults);

      // Check bucket
      try {
        const { data: buckets } = await supabase.storage.listBuckets();
        const brandsBucket = buckets?.find((b) => b.name === "brands");
        setBucketExists(!!brandsBucket);
      } catch {
        setBucketExists(false);
      }
    } catch (error) {
      toast.error("Erreur lors de la vérification");
    } finally {
      setChecking(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) checkSetup();
  }, [user]);

  const allTablesExist = tables.every((t) => t.exists);

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Setup Status</h1>
            <p className="text-muted-foreground">
              Vérifiez la configuration de votre base de données
            </p>
          </div>
          <Button onClick={checkSetup} disabled={checking}>
            {checking ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Vérifier
          </Button>
        </div>

        {/* Storage Bucket */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Storage Bucket
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium">brands</span>
                <Badge variant={bucketExists ? "default" : "destructive"}>
                  {bucketExists === null ? "Checking..." : bucketExists ? "Configuré" : "Manquant"}
                </Badge>
              </div>
              {bucketExists === false && (
                <div className="text-sm text-muted-foreground">
                  <p>Créez le bucket dans Supabase Dashboard → Storage → New bucket</p>
                  <p className="text-xs">Nom: <code>brands</code> | Public: Oui</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Tables */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Database Tables
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {tables.map((table) => (
                <div
                  key={table.name}
                  className="flex items-center justify-between rounded-lg border px-4 py-2"
                >
                  <div className="flex items-center gap-2">
                    {table.exists ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <X className="h-4 w-4 text-red-500" />
                    )}
                    <span className="font-mono text-sm">{table.name}</span>
                  </div>
                  <Badge variant={table.exists ? "default" : "destructive"}>
                    {table.exists ? "OK" : "Missing"}
                  </Badge>
                </div>
              ))}
            </div>

            {!allTablesExist && (
              <div className="mt-4 p-4 rounded-lg bg-muted">
                <p className="text-sm font-medium mb-2">SQL à exécuter dans Supabase SQL Editor :</p>
                <code className="text-xs text-muted-foreground">
                  Collez le contenu de supabase-schema.sql
                </code>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
