<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/../../config.php';

$rawInput = file_get_contents('php://input');
$data = json_decode($rawInput, true);

$title = isset($data['title']) ? trim($data['title']) : '';
$message = isset($data['message']) ? trim($data['message']) : '';
$targetUrl = isset($data['url']) ? trim($data['url']) : 'https://www.egooleapp.com.ng';

if (empty($title) || empty($message)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Title and message are required.']);
    exit;
}

$appId = defined('ONESIGNAL_APP_ID') ? ONESIGNAL_APP_ID : '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';
$restKey = defined('ONESIGNAL_REST_KEY') ? ONESIGNAL_REST_KEY : '';

if (empty($restKey) || strpos($restKey, 'xxx') !== false) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'OneSignal REST API Key is not configured in config.php. Please add your real os_v2_app_... key.']);
    exit;
}

$payload = [
    'app_id' => $appId,
    'included_segments' => ['All'],
    'headings' => ['en' => $title],
    'contents' => ['en' => $message],
    'url' => $targetUrl ? $targetUrl : 'https://www.egooleapp.com.ng'
];

$ch = curl_init('https://onesignal.com/api/v1/notifications');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json; charset=utf-8',
    'Authorization: Basic ' . $restKey
]);
curl_setopt($ch, CURLOPT_TIMEOUT, 15);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($curlError) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'OneSignal cURL error: ' . $curlError]);
    exit;
}

$responseData = json_decode($response, true);

if ($httpCode >= 200 && $httpCode < 300) {
    echo json_encode([
        'ok' => true,
        'deliveredCount' => isset($responseData['recipients']) ? $responseData['recipients'] : 1,
        'onesignalSent' => 1,
        'response' => $responseData
    ]);
} else {
    http_response_code($httpCode);
    $osErr = isset($responseData['errors']) ? implode(', ', (array)$responseData['errors']) : 'HTTP error ' . $httpCode;
    echo json_encode(['ok' => false, 'error' => 'OneSignal API Error: ' . $osErr, 'raw' => $responseData]);
}
