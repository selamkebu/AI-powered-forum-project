import { apiClient } from "../core/api.client";

//send a post request to the backend to assess if answer is fit
async function assessAnswerFit(questionHash, answerText) {
  // ADDED /api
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
  // ADDED /api
  let response = await apiClient.post("/api/answers", {
    questionId,
    content,
  });
  return response.data.data;
}

// NEW: Update an existing answer
async function updateAnswer(answerId, content) {
  // ADDED /api
  let response = await apiClient.put(`/api/answers/${answerId}`, {
    content,
  });
  return response.data.data;
}

export { assessAnswerFit, postAnswer, updateAnswer };
