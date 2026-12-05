import { apiClient } from "../core/api.client";

//send a post request to the backend to assess if anwswer is fit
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

export { assessAnswerFit, postAnswer, voteOnAnswer };
