import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";

import {
  FilePlus2,
  Upload,
  Trash2,
  Sparkles,
  FileText,
} from "lucide-react";

// Import the frontend service, not the backend source file.
import {
  listDocuments,
  uploadPdf,
  deleteDocument,
  searchInDocument,
  queryDocument,
  fetchPdfObjectUrl,
} from "../../services/rag/rag.service.js";

import RagAnswerBody from "../../components/RagAnswerBody/RagAnswerBody";
import styles from "./RagDocuments.module.css";

/* =========================================================
   HELPER FUNCTIONS
========================================================= */

const formatFileSize = (bytes) => {
  if (bytes == null || Number.isNaN(Number(bytes))) return "";

  const size = Number(bytes);

  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
};

const getDocumentId = (doc) =>
  doc?.document_id ?? doc?.id ?? doc?._id ?? null;

const sameId = (a, b) =>
  a != null && b != null && String(a) === String(b);

const getDocumentTitle = (doc) =>
  doc?.title ?? doc?.filename ?? doc?.name ?? "Untitled PDF";

const getDocumentStatus = (doc) =>
  String(doc?.status || "pending").toLowerCase();

/**
- Handles common Axios and backend response formats.
 *
- Axios response:
- response.data = { success: true, data: [...] }
 *
- Direct backend response:
- { success: true, data: [...] }
 *
- Direct array/object:
- [...]
 */
const unwrapApiPayload = (response) => {
  let payload = response?.data ?? response;

  // Unwrap the backend response envelope.
  if (
    payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    Object.prototype.hasOwnProperty.call(payload, "data") &&
    (
      Object.prototype.hasOwnProperty.call(payload, "success") ||
      Object.prototype.hasOwnProperty.call(payload, "message")
    )
  ) {
    payload = payload.data;
  }

  return payload;
};

const normalizeDocuments = (payload) => {
  if (Array.isArray(payload)) return payload;

  if (Array.isArray(payload?.documents)) {
    return payload.documents;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  return [];
};

const normalizeSearchResults = (payload) => {
  if (Array.isArray(payload)) return payload;

  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.matches)) return payload.matches;
  if (Array.isArray(payload?.chunks)) return payload.chunks;
  if (Array.isArray(payload?.passages)) return payload.passages;

  return [];
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.msg ||
  error?.message ||
  fallback;

const getAnswerText = (response) => {
  if (typeof response === "string") return response;

  return (
    response?.answer ??
    response?.response ??
    response?.output ??
    response?.text ??
    response?.result?.answer ??
    ""
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const RagDocuments = () => {
  /* -------------------------------------------------------
     DOCUMENT LIBRARY
  ------------------------------------------------------- */

  const [documents, setDocuments] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");

  /* -------------------------------------------------------
     UPLOAD
  ------------------------------------------------------- */

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const fileInputRef = useRef(null);

  /* -------------------------------------------------------
     SELECTED DOCUMENT
  ------------------------------------------------------- */

  const [selectedDocId, setSelectedDocId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const selectedDoc =
    documents.find((doc) =>
      sameId(getDocumentId(doc), selectedDocId)
    ) || null;

  const selectedStatus = getDocumentStatus(selectedDoc);
  const isReady = selectedStatus === "ready";
  const isFailed = selectedStatus === "failed";

  /* -------------------------------------------------------
     TABS
  ------------------------------------------------------- */

  const [activeTab, setActiveTab] = useState("ask");

  /* -------------------------------------------------------
     PDF PREVIEW
  ------------------------------------------------------- */

  const [previewUrl, setPreviewUrl] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");

  /* -------------------------------------------------------
     SEMANTIC SEARCH
  ------------------------------------------------------- */

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const [searchError, setSearchError] = useState("");

  /* -------------------------------------------------------
     ASK AI
  ------------------------------------------------------- */

  const [askQuery, setAskQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [askResponse, setAskResponse] = useState(null);
  const [askError, setAskError] = useState("");

  /* =========================================================
     LOAD DOCUMENTS
  ========================================================= */

  const loadDocuments = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingList(true);
      setListError("");
    }

    try {
      const response = await listDocuments();
      const payload = unwrapApiPayload(response);
      const list = normalizeDocuments(payload);

      setDocuments(list);

      // Deselect the document if it no longer exists.
      setSelectedDocId((previousId) => {
        if (previousId === null) return null;

        const stillExists = list.some((doc) =>
          sameId(getDocumentId(doc), previousId)
        );

        return stillExists ? previousId : null;
      });
    } catch (error) {
      console.error("Load documents error:", error);

      if (!silent) {
        setListError(
          getErrorMessage(error, "Could not load documents.")
        );
      }
    } finally {
      if (!silent) {
        setLoadingList(false);
      }
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  /* =========================================================
     POLL DOCUMENTS THAT ARE STILL PROCESSING
  ========================================================= */

  useEffect(() => {
    const hasProcessingDocuments = documents.some((doc) =>
      ["pending", "processing"].includes(getDocumentStatus(doc))
    );

    if (!hasProcessingDocuments) return undefined;

    const interval = setInterval(() => {
      loadDocuments(true);
    }, 4000);

    return () => clearInterval(interval);
  }, [documents, loadDocuments]);

  /* =========================================================
     RESET TOOLS WHEN SELECTED DOCUMENT CHANGES
  ========================================================= */

  useEffect(() => {
    setActiveTab("ask");

    setSearchQuery("");
    setSearchResults(null);
    setSearchError("");

    setAskQuery("");
    setAskResponse(null);
    setAskError("");
  }, [selectedDocId]);

  /* =========================================================
     PDF PREVIEW
  ========================================================= */

  useEffect(() => {
    let cancelled = false;
    let objectUrlCreatedHere = "";

    if (!selectedDocId || !isReady) {
      setPreviewUrl("");
      setPreviewError("");
      setLoadingPreview(false);

      return undefined;
    }

    const loadPreview = async () => {
      setLoadingPreview(true);
      setPreviewError("");
      setPreviewUrl("");

      try {
        const result = await fetchPdfObjectUrl(selectedDocId);

        let url = "";

        // The service may return a URL directly.
        if (typeof result === "string") {
          url = result;
        }
        // The service may return a Blob directly.
        else if (result instanceof Blob) {
          url = URL.createObjectURL(result);
          objectUrlCreatedHere = url;
        }
        // Or it may return an Axios response containing a Blob.
        else if (result?.data instanceof Blob) {
          url = URL.createObjectURL(result.data);
          objectUrlCreatedHere = url;
        }
        // Or an object containing a URL.
        else if (typeof result?.url === "string") {
          url = result.url;
        }

        if (!url) {
          throw new Error("No PDF preview URL was returned.");
        }

        if (cancelled) return;

        setPreviewUrl(url);
      } catch (error) {
        console.error("PDF preview error:", error);

        if (!cancelled) {
          setPreviewError(
            getErrorMessage(
              error,
              "Could not load document preview."
            )
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPreview(false);
        }
      }
    };

    loadPreview();

    return () => {
      cancelled = true;

      // Revoke only URLs created by this component.
      if (objectUrlCreatedHere) {
        URL.revokeObjectURL(objectUrlCreatedHere);
      }
    };
  }, [selectedDocId, isReady]);

  /* =========================================================
     SELECT FILE
  ========================================================= */

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;

    setUploadError("");
    setSelectedFile(file);

    if (file && file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Please select a PDF file.");
      setSelectedFile(null);
      event.target.value = "";
    }
  };

  /* =========================================================
     UPLOAD PDF
  ========================================================= */

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;

    setUploading(true);
    setUploadError("");

    try {
      const response = await uploadPdf(selectedFile);
      const payload = unwrapApiPayload(response);

      const newDoc = payload?.document ?? payload;
      const newDocId = getDocumentId(newDoc);

      if (!newDoc || typeof newDoc !== "object") {
        throw new Error("The server returned an invalid upload response.");
      }

      // Add the document even if processing failed.
      // The backend returns failed documents instead of throwing.
      if (newDocId !== null) {
        setDocuments((previousDocuments) => [
          newDoc,
          ...previousDocuments.filter(
            (doc) => !sameId(getDocumentId(doc), newDocId)
          ),
        ]);

        setSelectedDocId(newDocId);
      } else {
        await loadDocuments(true);
      }

      if (getDocumentStatus(newDoc) === "failed") {
        setUploadError(
          newDoc.error_message || "PDF processing failed."
        );
      } else {
        setSelectedFile(null);

        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    } catch (error) {
      console.error("PDF upload error:", error);

      setUploadError(
        getErrorMessage(error, "Upload failed.")
      );
    } finally {
      setUploading(false);
    }
  };

  /* =========================================================
     SELECT DOCUMENT
  ========================================================= */

  const handleSelectDoc = (doc) => {
    const id = getDocumentId(doc);

    if (id === null || sameId(id, selectedDocId)) return;

    setSelectedDocId(id);
  };

  /* =========================================================
     DELETE DOCUMENT
  ========================================================= */

  const handleDelete = async (event, documentId) => {
    event.stopPropagation();

    if (deletingId !== null) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this document?"
    );

    if (!confirmed) return;

    setDeletingId(documentId);
    setListError("");

    try {
      await deleteDocument(documentId);

      setDocuments((previousDocuments) =>
        previousDocuments.filter(
          (doc) => !sameId(getDocumentId(doc), documentId)
        )
      );

      if (sameId(selectedDocId, documentId)) {
        setSelectedDocId(null);
      }
    } catch (error) {
      console.error("Delete document error:", error);

      setListError(
        getErrorMessage(error, "Could not delete document.")
      );
    } finally {
      setDeletingId(null);
    }
  };

  /* =========================================================
     SEMANTIC SEARCH
  ========================================================= */

  const handleSearch = async (event) => {
    event.preventDefault();

    if (!selectedDocId || !searchQuery.trim() || searching) {
      return;
    }

    setSearching(true);
    setSearchError("");
    setSearchResults(null);

    try {
      const response = await searchInDocument(
        selectedDocId,
        searchQuery.trim()
      );

      const payload = unwrapApiPayload(response);

      setSearchResults(normalizeSearchResults(payload));
    } catch (error) {
      console.error("Semantic search error:", error);

      setSearchError(
        getErrorMessage(error, "Search failed.")
      );
    } finally {
      setSearching(false);
    }
  };

  /* =========================================================
     ASK AI
  ========================================================= */

  const handleAsk = async (event) => {
    event.preventDefault();

    if (!selectedDocId || !askQuery.trim() || asking) {
      return;
    }

    setAsking(true);
    setAskError("");
    setAskResponse(null);

    try {
      const response = await queryDocument(
        selectedDocId,
        askQuery.trim()
      );

      // Unwrap once. Do not unwrap payload.data a second time.
      const payload = unwrapApiPayload(response);

      setAskResponse(payload);
    } catch (error) {
      console.error("Ask AI error:", error);

      setAskError(
        getErrorMessage(error, "Could not get an answer.")
      );
    } finally {
      setAsking(false);
    }
  };

  /* =========================================================
     REFRESH
  ========================================================= */

  const handleRefresh = () => {
    loadDocuments();
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className={styles.page}>

      {/* PAGE HEADER */}

      <header className={styles.heroCard}>
        <span className={styles.eyebrow}>KNOWLEDGE BASE</span>

        <h1 className={styles.heroTitle}>
          Private PDF library
        </h1>

        <p className={styles.heroDescription}>
          Upload study or reference PDFs to your own workspace. Each file is
          indexed for semantic search and optional AI answers that cite passages
          from that document only. File size limits apply on the server; other
          users never see your uploads.
        </p>
      </header>

      {/* GLOBAL ERROR */}

      {listError && (
        <div className={styles.errorBanner} role="alert">
          {listError}
        </div>
      )}

      {/* MAIN WORKSPACE */}

      <div className={styles.workspaceGrid}>

        {/* LEFT: DOCUMENT LIBRARY */}

        <aside className={styles.libraryCard}>

          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Library</h2>
            <p className={styles.cardSubtitle}>
              Add PDFs here. Processing runs once per upload.
            </p>
          </div>

          {/* UPLOAD AREA */}

          <div className={styles.uploadBox}>
            <p className={styles.uploadHint}>
              Accepted format: PDF. Maximum file size is enforced by the server.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              className={styles.hiddenInput}
              disabled={uploading}
            />

            <div className={styles.uploadActions}>
              <button
                type="button"
                className={styles.chooseBtn}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <FilePlus2 size={15} />
                <span>Choose file</span>
              </button>

              <button
                type="button"
                className={styles.uploadBtn}
                onClick={handleUpload}
                disabled={!selectedFile || uploading}
              >
                <Upload size={15} />
                <span>{uploading ? "Uploading..." : "Upload"}</span>
              </button>
            </div>

            {selectedFile ? (
              <div className={styles.selectedFilePill}>
                <div className={styles.selectedFileInfo}>
                  <FileText size={15} className={styles.fileIcon} />
                  <span className={styles.selectedFileName}>
                    {selectedFile.name}
                  </span>
                </div>

                <span className={styles.selectedFileSize}>
                  {formatFileSize(selectedFile.size)}
                </span>
              </div>
            ) : (
              <p className={styles.noFileText}>No file selected.</p>
            )}

            {uploadError && (
              <p className={styles.inlineError} role="alert">
                {uploadError}
              </p>
            )}
          </div>

          {/* DOCUMENT LIST */}

          <div className={styles.docListSection}>
            {loadingList ? (
              <p className={styles.statusMessage}>
                Loading your library...
              </p>
            ) : documents.length === 0 ? (
              <p className={styles.statusMessage}>
                Your library is empty. Upload a PDF to index it for search and Q&amp;A.
              </p>
            ) : (
              <ul className={styles.docList}>
                {documents.map((doc, index) => {
                  const id = getDocumentId(doc);
                  const status = getDocumentStatus(doc);
                  const title = getDocumentTitle(doc);
                  const isSelected = sameId(id, selectedDocId);

                  const statusClass =
                    status === "ready"
                      ? styles.badgeReady
                      : status === "failed"
                        ? styles.badgeFailed
                        : styles.badgeProcessing;

                  return (
                    <li
                      key={id ?? `document-${index}`}
                      className={`${styles.docItem} ${
                        isSelected ? styles.docItemSelected : ""
                      }`}
                      onClick={() => handleSelectDoc(doc)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" ||
                          event.key === " "
                        ) {
                          event.preventDefault();
                          handleSelectDoc(doc);
                        }
                      }}
                    >
                      <div className={styles.docItemMain}>
                        <span className={styles.docName}>
                          {title}
                        </span>

                        <span
                          className={`${styles.statusBadge} ${statusClass}`}
                        >
                          {status.toUpperCase()}
                        </span>
                      </div>

                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={(event) => handleDelete(event, id)}
                        disabled={deletingId !== null}
                        aria-label={`Delete ${title}`}
                        title="Delete document"
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* RIGHT: DOCUMENT WORKSPACE */}

        <section className={styles.detailCard}>

          {!selectedDoc ? (
            <div className={styles.emptyStateBox}>
              <p>
                Choose a document from the library to open the reader, run
                semantic search over its text, and ask questions with
                AI-assisted answers grounded in that file.
              </p>
            </div>
          ) : isFailed ? (
            <div className={styles.failedMessage}>
              <div className={styles.failedIcon}>
                <FileText size={24} />
              </div>

              <h3>Document processing failed</h3>

              <p>
                {selectedDoc.error_message ||
                  "The server could not process this PDF. Please check the file and upload it again."}
              </p>

              <p className={styles.failedHint}>
                This document cannot be searched or previewed
                until it has been uploaded and processed successfully.
              </p>
            </div>
          ) : !isReady ? (
            <div className={styles.emptyStateBox}>
              <p>
                This document is not ready for preview or AI tools. Current
                status: <strong>{selectedStatus}</strong>.
              </p>
            </div>
          ) : (
            <div className={styles.workspaceContent}>

              {/* SECTION 1: READER */}

              <div className={styles.toolSection}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>Reader</h2>
                  <p className={styles.cardSubtitle}>
                    Inline preview of the selected PDF.
                  </p>
                </div>

                <div className={styles.readerFrame}>
                  {loadingPreview ? (
                    <div className={styles.readerPlaceholder}>
                      Loading document preview...
                    </div>
                  ) : previewError ? (
                    <div className={styles.readerPlaceholder}>
                      {previewError}
                    </div>
                  ) : previewUrl ? (
                    <iframe
                      src={previewUrl}
                      title={getDocumentTitle(selectedDoc)}
                      className={styles.pdfIframe}
                    />
                  ) : (
                    <div className={styles.readerPlaceholder} />
                  )}
                </div>
              </div>

              <hr className={styles.sectionDivider} />

              {/* SECTION 2: SEMANTIC SEARCH */}

              <div className={styles.toolSection}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>Semantic search</h2>
                  <p className={styles.cardSubtitle}>
                    Finds passages by meaning (embeddings), not only exact keywords.
                  </p>
                </div>

                <form
                  onSubmit={handleSearch}
                  className={styles.formBlock}
                >
                  <label
                    htmlFor="rag-search-input"
                    className={styles.fieldLabel}
                  >
                    Search query
                  </label>

                  <input
                    id="rag-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(event) =>
                      setSearchQuery(event.target.value)
                    }
                    placeholder="Describe the topic or phrase you are looking for"
                    className={styles.textInput}
                  />

                  <button
                    type="submit"
                    className={styles.primaryBtn}
                    disabled={searching || !searchQuery.trim()}
                  >
                    <Sparkles size={15} />
                    <span>
                      {searching ? "Searching..." : "Search"}
                    </span>
                  </button>
                </form>

                {searchError && (
                  <div className={styles.errorBanner} role="alert">
                    {searchError}
                  </div>
                )}

                {searchResults !== null && (
                  <div className={styles.resultsContainer}>
                    {searchResults.length === 0 ? (
                      <p className={styles.statusMessage}>
                        No matching passages found.
                      </p>
                    ) : (
                      <ul className={styles.chunkList}>
                        {searchResults.map((item, index) => {
                          const score =
                            typeof item.score === "number"
                              ? item.score
                              : typeof item.similarity === "number"
                                ? item.similarity
                                : null;

                          const content =
                            item.content ||
                            item.text ||
                            item.excerpt ||
                            item.chunk ||
                            "";

                          const pageStart =
                            item.pageStart ??
                            item.page_start ??
                            item.page ??
                            null;

                          const pageEnd =
                            item.pageEnd ??
                            item.page_end ??
                            null;

                          return (
                            <li
                              key={item.id ?? item.chunk_id ?? `chunk-${index}`}
                              className={styles.chunkCard}
                            >
                              <div className={styles.chunkMeta}>
                                <span>
                                  {pageStart != null
                                    ? pageEnd != null && pageEnd !== pageStart
                                      ? `Pages ${pageStart}–${pageEnd}`
                                      : `Page ${pageStart}`
                                    : `Passage ${index + 1}`}
                                </span>

                                {score !== null && (
                                  <span className={styles.scorePill}>
                                    {(score * 100).toFixed(0)}% match
                                  </span>
                                )}
                              </div>

                              <p className={styles.chunkText}>{content}</p>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <hr className={styles.sectionDivider} />

              {/* SECTION 3: ASK WITH AI */}

              <div className={styles.toolSection}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>Ask with AI</h2>
                  <p className={styles.cardSubtitle}>
                    Answers use only retrieved excerpts from this PDF, with
                    citations where possible. When the document includes code,
                    the reply may show it in formatted blocks you can copy.
                  </p>
                </div>

                <form
                  onSubmit={handleAsk}
                  className={styles.formBlock}
                >
                  <label
                    htmlFor="rag-ask-input"
                    className={styles.fieldLabel}
                  >
                    Question
                  </label>

                  <textarea
                    id="rag-ask-input"
                    rows={3}
                    value={askQuery}
                    onChange={(event) =>
                      setAskQuery(event.target.value)
                    }
                    placeholder="Ask a clear question in plain language. If the document does not cover it, the model should say so."
                    className={styles.textareaInput}
                  />

                  <button
                    type="submit"
                    className={styles.primaryBtn}
                    disabled={asking || !askQuery.trim()}
                  >
                    <Sparkles size={15} />
                    <span>
                      {asking ? "Generating answer..." : "Ask"}
                    </span>
                  </button>
                </form>

                {askError && (
                  <div className={styles.errorBanner} role="alert">
                    {askError}
                  </div>
                )}

                {askResponse && (
                  <div className={styles.answerBox}>
                    <h3>AI Answer</h3>

                    {getAnswerText(askResponse) ? (
                      <RagAnswerBody
                        answer={getAnswerText(askResponse)}
                        citations={
                          askResponse?.citations ||
                          askResponse?.sources ||
                          []
                        }
                      />
                    ) : (
                      <p className={styles.statusMessage}>
                        The server returned a response, but no answer
                        text was found. Check the response format from
                        your AI service.
                      </p>
                    )}
                  </div>
                )}
              </div>

            </div>
          )}
        </section>

      </div>
    </div>
  );
};

export default RagDocuments;