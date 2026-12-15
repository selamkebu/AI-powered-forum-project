import { apiClient } from "../core/api.client";

//send a post request to the backend to assess if answer is fit
async function assessAnswerFit(questionHash, answerText) {
  let response = await apiClient.post(
    `/api/questions/${questionHash}/answer-fit`,
    {
      answerText,
    },
  );
  return response.data.data;
}

//send a post request to the backend to post the answer
async function postAnswer(questionId, content) {
  let response = await apiClient.post("/api/answers", {
    questionId,
    content,
  });
  return response.data.data;
}

// NEW: Update an existing answer
async function updateAnswer(answerId, content) {
  let response = await apiClient.put(`/api/answers/${answerId}`, {
    content,
  });
  return response.data.data;
}

async function deleteAnswer(answerId) {
  try {
    const response = await apiClient.delete(`/api/answers/${answerId}`);
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      "Failed to delete answer. Please try again.";
    throw new Error(message);
  }
}

// NEW: Vote on an answer (upvote/downvote)
async function voteOnAnswer(answerId, value) {
  try {
    const response = await apiClient.post(`/api/answers/${answerId}/vote`, {
      value,
    });
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.msg ||
      error.response?.data?.message ||
      "Failed to record vote. Please try again.";
    throw new Error(message);
  }
}


// Accept an answer to a question
async function acceptAnswer(answerId) {
  try {
    const response = await apiClient.post(
      `/api/answers/${answerId}/accept`
    );
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      "Failed to accept answer. Please try again.";
    throw new Error(message);
  }
}

export {
  assessAnswerFit,
  postAnswer,
  updateAnswer,
  deleteAnswer,
  voteOnAnswer,
  acceptAnswer,
};