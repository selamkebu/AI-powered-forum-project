
// const API_BASE_URL =
//   import.meta.env.VITE_API_BASE_URL ||
//   "http://localhost:3777";

// const RAG_API_URL =
//   import.meta.env.VITE_RAG_API_URL ||
//   `${API_BASE_URL.replace(/\/+$/, "")}/api/rag/documents`;

// /**
//  * Build the API URL.
//  * Supports either:
//  *   http://localhost:3777
//  * or:
//  *   http://localhost:3777/api/rag/documents
//  */
// const DOCUMENTS_URL = RAG_API_URL.replace(/\/+$/, "");

// /**
//  * Get the authentication token saved by the login process.
//  */
// const getAuthToken = () => {
//   const keys = ["token", "authToken", "accessToken"];

//   for (const key of keys) {
//     const token = localStorage.getItem(key);

//     if (token) {
//       return token;
//     }
//   }

//   return null;
// };

// /**
//  * Build request headers.
//  */
// const getHeaders = (additionalHeaders = {}) => {
//   const headers = {
//     ...additionalHeaders,
//   };

//   const token = getAuthToken();

//   if (token) {
//     headers.Authorization = `Bearer ${token}`;
//   }

//   return headers;
// };

// /**
//  * Read an API response safely.
//  */
// const parseResponse = async (response) => {
//   const contentType = response.headers.get("content-type") || "";

//   if (contentType.includes("application/json")) {
//     return response.json();
//   }

//   return response.text();
// };

// /**
//  * Handle API errors consistently.
//  */
// const handleResponse = async (response) => {
//   const payload = await parseResponse(response);

//   if (!response.ok) {
//     const message =
//       typeof payload === "string"
//         ? payload
//         : payload?.message ||
//           payload?.error ||
//           payload?.errors?.[0]?.message ||
//           `Request failed with status ${response.status}`;

//     throw new Error(message);
//   }

//   return payload;
// };

// /**
//  * Make an authenticated API request.
//  */
// // const apiRequest = async (url, options = {}) => {
// //   const response = await fetch(url, {
// //     ...options,
// //     headers: getHeaders(options.headers),
// //     credentials: "include",
// //   });

// //   return handleResponse(response);
// // };



// /**
//  * GET /api/rag/documents
//  *
//  * Get all uploaded RAG documents.
//  */
// export const listDocuments = async () => {
//   return apiRequest(DOCUMENTS_URL, {
//     method: "GET",
//   });
// };

// /**
//  * POST /api/rag/documents
//  *
//  * Upload a PDF document.
//  * The backend expects the multipart field name to be "file".
//  */
// export const uploadPdf = async (file) => {
//   if (!file) {
//     throw new Error("Please select a PDF file.");
//   }

//   if (file.type !== "application/pdf" &&
//       !file.name.toLowerCase().endsWith(".pdf")) {
//     throw new Error("Only PDF files are allowed.");
//   }

//   const formData = new FormData();
//   formData.append("file", file);

//   return apiRequest(DOCUMENTS_URL, {
//     method: "POST",
//     body: formData,
//   });
// };

// /**
//  * DELETE /api/rag/documents/:documentId
//  *
//  * Delete a document.
//  */
// export const deleteDocument = async (documentId) => {
//   if (!documentId) {
//     throw new Error("Document ID is required.");
//   }

//   return apiRequest(
//     `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}`,
//     {
//       method: "DELETE",
//     }
//   );
// };

// /**
//  * GET /api/rag/documents/:documentId/search
//  *
//  * Search inside a document.
//  *
//  * Sends both "q" and "query" to support the backend
//  * query parameter names used in the current implementation.
//  */
// export const searchInDocument = async (documentId, query) => {
//   if (!documentId) {
//     throw new Error("Document ID is required.");
//   }

//   if (!query?.trim()) {
//     throw new Error("Please enter a search term.");
//   }

//   const params = new URLSearchParams({
//     q: query.trim(),
//     query: query.trim(),
//   });

//   return apiRequest(
//     `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/search?${params.toString()}`,
//     {
//       method: "GET",
//     }
//   );
// };

// /**
//  * POST /api/rag/documents/:documentId/query
//  *
//  * Ask an AI question about a document.
//  */
// export const queryDocument = async (documentId, query) => {
//   if (!documentId) {
//     throw new Error("Document ID is required.");
//   }

//   if (!query?.trim()) {
//     throw new Error("Please enter your question.");
//   }

//   return apiRequest(
//     `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/query`,
//     {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify({
//         query: query.trim(),
//         question: query.trim(),
//       }),
//     }
//   );
// };

// /**
//  * GET /api/rag/documents/:documentId/file
//  *
//  * Fetch the PDF file and return a browser object URL.
//  * The React component should revoke this URL when it
//  * is no longer being used.
//  */
// export const fetchPdfObjectUrl = async (documentId) => {
//   if (!documentId) {
//     throw new Error("Document ID is required.");
//   }

//   // const response = await fetch(
//   //   `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/file`,
//   //   {
//   //     method: "GET",
//   //     headers: getHeaders(),
//   //     credentials: "include",
//   //   }
//   // );
//   const response = await fetch(
//   `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/file`,
//   {
//     method: "GET",
//     headers: getHeaders(),
//   }
// );



//   if (!response.ok) {
//     const payload = await parseResponse(response);

//     const message =
//       typeof payload === "string"
//         ? payload
//         : payload?.message ||
//           payload?.error ||
//           `Could not load PDF. Status: ${response.status}`;

//     throw new Error(message);
//   }

//   const blob = await response.blob();

//   if (!blob.size) {
//     throw new Error("The PDF file is empty.");
//   }

//   return URL.createObjectURL(blob);
// };

/* =========================================================
   RAG FRONTEND API SERVICE
========================================================= */

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:3777";

const DOCUMENTS_URL =
  `${API_BASE_URL.replace(/\/+$/, "")}/api/rag/documents`;

/* =========================================================
   AUTHENTICATION
========================================================= */

const getAuthToken = () => {
  const keys = ["token", "authToken", "accessToken"];

  for (const key of keys) {
    const token = localStorage.getItem(key);

    if (token) return token;
  }

  return null;
};

const getHeaders = (additionalHeaders = {}) => {
  const headers = { ...additionalHeaders };

  const token = getAuthToken();

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

/* =========================================================
   RESPONSE HANDLING
========================================================= */

const parseResponse = async (response) => {
  const contentType =
    response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  return response.text();
};

const handleResponse = async (response) => {
  const payload = await parseResponse(response);

  if (!response.ok) {
    const message =
      typeof payload === "string"
        ? payload
        : payload?.message ||
          payload?.error ||
          `Request failed: ${response.status}`;

    throw new Error(message);
  }

  return payload;
};

/* =========================================================
   COMMON API REQUEST FUNCTION
   IMPORTANT: Keep this function outside all other functions.
========================================================= */

const apiRequest = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: getHeaders(options.headers),
  });

  return handleResponse(response);
};

/* =========================================================
   1. LIST DOCUMENTS
   GET /api/rag/documents
========================================================= */

export const listDocuments = async () => {
  return apiRequest(DOCUMENTS_URL, {
    method: "GET",
  });
};

/* =========================================================
   2. UPLOAD PDF
   POST /api/rag/documents
========================================================= */

export const uploadPdf = async (file) => {
  if (!file) {
    throw new Error("Please select a PDF file.");
  }

  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    throw new Error("Only PDF files are allowed.");
  }

  const formData = new FormData();

  // Must match the upload field name in your backend.
  formData.append("file", file);

  return apiRequest(DOCUMENTS_URL, {
    method: "POST",
    body: formData,
  });
};

/* =========================================================
   3. DELETE DOCUMENT
   DELETE /api/rag/documents/:documentId
========================================================= */

export const deleteDocument = async (documentId) => {
  if (!documentId) {
    throw new Error("Document ID is required.");
  }

  return apiRequest(
    `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}`,
    {
      method: "DELETE",
    }
  );
};

/* =========================================================
   4. SEMANTIC SEARCH
   GET /api/rag/documents/:documentId/search
========================================================= */

export const searchInDocument = async (
  documentId,
  query
) => {
  if (!documentId) {
    throw new Error("Document ID is required.");
  }

  if (!query?.trim()) {
    throw new Error("Please enter a search term.");
  }

  const params = new URLSearchParams({
    q: query.trim(),
    query: query.trim(),
  });

  return apiRequest(
    `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/search?${params}`,
    {
      method: "GET",
    }
  );
};

/* =========================================================
   5. ASK AI
   POST /api/rag/documents/:documentId/query
========================================================= */

export const queryDocument = async (
  documentId,
  query
) => {
  if (!documentId) {
    throw new Error("Document ID is required.");
  }

  if (!query?.trim()) {
    throw new Error("Please enter your question.");
  }

  return apiRequest(
    `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/query`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: query.trim(),
        question: query.trim(),
      }),
    }
  );
};

/* =========================================================
   6. PDF PREVIEW
   GET /api/rag/documents/:documentId/file
========================================================= */

export const fetchPdfObjectUrl = async (documentId) => {
  if (!documentId) {
    throw new Error("Document ID is required.");
  }

  const response = await fetch(
    `${DOCUMENTS_URL}/${encodeURIComponent(documentId)}/file`,
    {
      method: "GET",
      headers: getHeaders(),
    }
  );

  if (!response.ok) {
    const payload = await parseResponse(response);

    const message =
      typeof payload === "string"
        ? payload
        : payload?.message ||
          payload?.error ||
          `Could not load PDF: ${response.status}`;

    throw new Error(message);
  }

  const blob = await response.blob();

  if (!blob.size) {
    throw new Error("The PDF file is empty.");
  }

  return URL.createObjectURL(blob);
};
