# **Notification System – API Documentation**

## **1\. Overview**

The notification system informs users when another user answers their questions in the Evangadi AI-Powered Forum.

For example:

* User A creates a question.  
* User B answers User A's question.  
* The system automatically creates a notification for User A.  
* User A can see the notification in the Navbar notification bell.

## **2\. Authentication**

All notification endpoints require authentication.

Include the user's JWT token in the Authorization header:

`Authorization: Bearer YOUR_JWT_TOKEN`

## **3\. API Endpoints**

### **3.1 Get All Notifications**

**Method:** GET

**Endpoint:**  
`/api/notifications`

**Purpose:**  
Returns notifications belonging to the currently authenticated user.

### **3.2 Get Unread Notification Count**

**Method:** GET

**Endpoint:**  
`/api/notifications/unread-count`

**Purpose:**  
Returns the number of unread notifications for the authenticated user.

### **3.3 Mark One Notification as Read**

**Method:** PATCH

**Endpoint:**  
`/api/notifications/:id/read`

**Example:**  
`/api/notifications/3/read`

**Purpose:**  
Marks the specified notification as read.

A user can only update their own notifications.

### **3.4 Mark All Notifications as Read**

**Method:** PATCH

**Endpoint:**  
`/api/notifications/read-all`

**Purpose:**  
Marks all notifications belonging to the authenticated user as read.

## **4\. Automatic Notification Creation**

Notifications are automatically created when a user answers another user's question.

The answer service:

1. Checks whether the question exists.  
2. Prevents users from answering their own questions.  
3. Creates the answer.  
4. Creates a notification for the question owner.  
5. Commits the answer and notification in one database transaction.

## **5\. Database**

Migration file:

`backend/db/migrations/001_create_notifications.sql`

The migration creates the `notifications` table.

It stores:

* Notification ID  
* Recipient ID  
* Sender ID  
* Question ID  
* Answer ID  
* Notification type  
* Message  
* Read status  
* Creation date

The migration must be applied to each developer's database before using the feature.

## **6\. Frontend Integration**

The notification system is integrated into:

`frontend/src/components/Navbar/Navbar.jsx`

Main component:

`frontend/src/components/Notifications/Notifications.jsx`

The notification component displays:

* Notification bell  
* Unread count badge  
* Notification dropdown  
* Notification messages  
* Read/unread status

Users can click a notification to navigate to the related question.

## **7\. Testing Workflow**

1. Log in as User A.  
2. Create a question.  
3. Log in as User B.  
4. Answer User A's question.  
5. Log back in as User A.  
6. Open the notification bell.  
7. Verify that the notification appears.  
8. Test marking one notification as read.  
9. Test marking all notifications as read.

## **8\. GitHub**

Feature branch: `feature/notifications`

Commit: `efae863`

Repository:  
[https\://github.com/selamkebu/AI-powered-forum-project](https://github.com/selamkebu/AI-powered-forum-project)

