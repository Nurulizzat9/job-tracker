import { createClient } from "../supabase/client";

export const categories = ["Resume", "Cover letter", "Portfolio", "Certificate"] as const;
export type Category = (typeof categories)[number];

export type DocumentRecord = {
  id: string;
  name: string;
  category: Category;
  storage_path: string;
  size_bytes: number;
  created_at: string;
  application_documents: { application_id: string }[];
};

const bucket = "job-documents";
const mimeTypes = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function listDocuments(): Promise<DocumentRecord[]> {
  const { data, error } = await createClient()
    .from("documents")
    .select("id,name,category,storage_path,size_bytes,created_at,application_documents(application_id)")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function uploadDocument(file: File, category: Category) {
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  if (extension !== "pdf" && extension !== "doc" && extension !== "docx") {
    throw new Error("Choose a PDF or Word document.");
  }
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw new Error("Choose a non-empty file up to 10 MB.");
  }

  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Log in to upload a document.");

  const id = crypto.randomUUID();
  const path = `${user.id}/${id}.${extension}`;
  const storage = supabase.storage.from(bucket);
  const { error: uploadError } = await storage.upload(path, file, { contentType: mimeTypes[extension] });
  if (uploadError) throw new Error(uploadError.message);

  const { error: insertError } = await supabase.from("documents").insert({
    id, name: file.name, category, storage_path: path, size_bytes: file.size,
  });
  if (insertError) {
    const { data, error: checkError } = await supabase.from("documents").select("id").eq("id", id).maybeSingle();
    if (!checkError && !data) await storage.remove([path]);
    if (!data) throw new Error(insertError.message);
  }
}

export async function downloadDocument(document: Pick<DocumentRecord, "storage_path" | "name">) {
  const { data, error } = await createClient().storage.from(bucket)
    .createSignedUrl(document.storage_path, 60, { download: document.name });
  if (error) throw new Error(error.message);
  const link = window.document.createElement("a");
  link.href = data.signedUrl;
  link.rel = "noopener noreferrer";
  link.click();
}


export async function getDocumentViewUrl(document: Pick<DocumentRecord, "storage_path">) {
  const { data, error } = await createClient().storage.from(bucket)
    .createSignedUrl(document.storage_path, 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function deleteDocument(id: string) {
  const supabase = createClient();
  const { data: document, error: readError } = await supabase.from("documents")
    .select("storage_path").eq("id", id).maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!document) return;

  const storage = supabase.storage.from(bucket);
  const { data: removed, error: storageError } = await storage.remove([document.storage_path]);
  if (storageError) throw new Error(storageError.message);
  if (!removed?.length) {
    const result = await storage.exists(document.storage_path);
    if (result.data) throw new Error("The file could not be removed from storage.");
    if (result.error && !("status" in result.error && result.error.status === 404)) {
      throw new Error(result.error.message);
    }
  }

  const { error } = await supabase.from("documents").delete().eq("id", id).select("id").single();
  if (error) throw new Error("The file was removed, but the list could not be updated. Retry Delete to finish.");
}
