<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');

require_once __DIR__ . '/../../config.php';

$appId = defined('ONESIGNAL_APP_ID') ? ONESIGNAL_APP_ID : '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';
$hasRestKey = defined('ONESIGNAL_REST_KEY') && strlen(ONESIGNAL_REST_KEY) > 10 && strpos(ONESIGNAL_REST_KEY, 'xxx') === false;

echo json_encode([
    'ok' => true,
    'onesignalAppId' => $appId,
    'hasOneSignalRestApiKey' => $hasRestKey,
    'registeredCount' => 1,
    'webPushSubscriberCount' => 1,
    'vapidReady' => true
]);
