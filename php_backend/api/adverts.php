<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/../config.php';

$method = $_SERVER['REQUEST_METHOD'];
$storeFile = __DIR__ . '/../data/adverts.json';

if (!file_exists(dirname($storeFile))) {
    mkdir(dirname($storeFile), 0755, true);
}

if ($method === 'GET') {
    $adverts = [];
    if (file_exists($storeFile)) {
        $content = file_get_contents($storeFile);
        $decoded = json_decode($content, true);
        if (is_array($decoded)) {
            $adverts = $decoded;
        }
    }
    echo json_encode(['ok' => true, 'adverts' => $adverts]);
    exit;
}

if ($method === 'POST') {
    $rawInput = file_get_contents('php://input');
    $body = json_decode($rawInput, true);

    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid JSON payload.']);
        exit;
    }

    if (!isset($body['id']) || empty(trim($body['id']))) {
        $body['id'] = 'adv_' . uniqid();
    }
    $body['updatedAtMs'] = time() * 1000;

    $adverts = [];
    if (file_exists($storeFile)) {
        $content = file_get_contents($storeFile);
        $decoded = json_decode($content, true);
        if (is_array($decoded)) {
            $adverts = $decoded;
        }
    }

    $found = false;
    foreach ($adverts as &$adv) {
        if (isset($adv['id']) && $adv['id'] === $body['id']) {
            $adv = array_merge($adv, $body);
            $found = true;
            break;
        }
    }
    unset($adv);

    if (!$found) {
        array_unshift($adverts, $body);
    }

    file_put_contents($storeFile, json_encode($adverts, JSON_PRETTY_PRINT));
    echo json_encode(['ok' => true, 'advert' => $body, 'adverts' => $adverts]);
    exit;
}

if ($method === 'PATCH') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $parts = explode('/', trim($uriPath, '/'));
    $targetId = end($parts);
    if ($targetId === 'adverts' && isset($_GET['id'])) {
        $targetId = $_GET['id'];
    }

    $rawInput = file_get_contents('php://input');
    $body = json_decode($rawInput, true);

    $adverts = [];
    if (file_exists($storeFile)) {
        $content = file_get_contents($storeFile);
        $decoded = json_decode($content, true);
        if (is_array($decoded)) {
            $adverts = $decoded;
        }
    }

    $updatedAdvert = null;
    foreach ($adverts as &$adv) {
        if (isset($adv['id']) && $adv['id'] === $targetId) {
            foreach ($body as $k => $v) {
                $adv[$k] = $v;
            }
            $adv['updatedAtMs'] = time() * 1000;
            $updatedAdvert = $adv;
            break;
        }
    }
    unset($adv);

    file_put_contents($storeFile, json_encode($adverts, JSON_PRETTY_PRINT));
    echo json_encode(['ok' => true, 'advert' => $updatedAdvert, 'adverts' => $adverts]);
    exit;
}

echo json_encode(['ok' => true]);
