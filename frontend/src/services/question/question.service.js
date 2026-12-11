import { apiClient } from "../core/api.client.js";

// Get questions from the backend.
async function getQuestions({
  search,
  mine,
  page = 1,
  limit = 10,
  sortBy = "recent",
} = {}) {
  try {
    const params = {};
    const term = search?.trim();

    if (term) params.search = term;
    if (mine) params.mine = true;
    params.page = page;
    params.limit = limit;
    params.sortBy = sortBy;
    const response = await apiClient.get("/api/questions", { params });

    return {
      questions: response.data?.data ?? [],
      meta: response.data?.meta ?? null,
    };
  } catch (error) {
    throw handleQuestionError(error);
  }
}

// Search questions using AI semantic search.
async function searchQuestionsSemantic(query, { k, threshold } = {}) {
  try {
    const params = { query: query?.trim() };

    if (k !== undefined) params.k = k;
    if (threshold !== undefined) params.threshold = threshold;

    const response = await apiClient.get("/api/questions/search", {
      params,
    });

    return {
      questions: response.data?.data ?? [],
      meta: response.data?.meta ?? null,
    };
  } catch (error) {
    throw handleQuestionError(error);
  }
}

// Create and publish a new question.
async function createQuestion({ title, content, confirmDuplicate = false }) {
  try {
    const response = await apiClient.post("/api/questions", {
      title,
      content,
      confirmDuplicate,
    });

    return response.data;
  } catch (error) {
    throw handleQuestionError(error);
  }
}

// Convert API errors into friendly messages.
function handleQuestionError(error) {
  if (!error.response) {
    if (error.code === "ECONNABORTED") {
      return new Error("Request timed out. Please try again.");
    }

    return new Error(
      "Unable to connect to server. Please check your internet connection.",
    );
  }

  const status = error.response.status;
  const backendMessage =
    error.response.data?.msg || error.response.data?.message;

  switch (status) {
    case 400:
      return new Error(backendMessage || "Invalid request.");
    case 401:
      return new Error("Please log in to continue.");
    case 403:
      return new Error(
        backendMessage || "You are not authorized to perform this action.",
      );
    case 500:
      return new Error(
        "Something went wrong on our end. Please try again later.",
      );
    default:
      return new Error(backendMessage || "An unexpected error occurred.");
  }
}

//fetch a single quesion from the backend
async function getSingleQuestion(questionHash, answerSort = "newest") {
  let response = await apiClient.get(`/api/questions/${questionHash}`, {
    params: { answerSort },
  });
  return response.data;
}

// fetch the related questions from the backend
async function getRelatedQuestions(questionHash) {
  let response = await apiClient.get(`/api/questions/${questionHash}/similar`);
  return response.data;
}

// NEW: Update an existing question (Owner or Admin only)
async function updateQuestion(questionHash, title, content) {
  try {
    const response = await apiClient.put(`/api/questions/${questionHash}`, {
      title,
      content,
    });
    return response.data;
  } catch (error) {
    throw handleQuestionError(error);
  }
}

async function deleteQuestion(questionHash) {
  try {
    const response = await apiClient.delete(
      `/api/questions/${encodeURIComponent(questionHash)}`,
    );
    return response.data.data;
  } catch (error) {
    throw handleQuestionError(error);
  }
}

// NEW: Vote on a question (upvote/downvote)
async function voteOnQuestion(questionHash, value) {
  try {
    const response = await apiClient.post(
      `/api/questions/${questionHash}/vote`,
      { value },
    );
    return response.data.data;
  } catch (error) {
    throw handleQuestionError(error);
  }
}

export {
  getRelatedQuestions,
  getSingleQuestion,
  updateQuestion,
  deleteQuestion,
  voteOnQuestion,
};

export const questionService = {
  getQuestions,
  searchQuestionsSemantic,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  voteOnQuestion,
};
