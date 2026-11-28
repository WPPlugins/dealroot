<?php
/**
 * Elementor Pro Forms integration.
 *
 * @package Dealroot
 */

namespace Dealroot\Forms;

use Dealroot\Capture;

defined( 'ABSPATH' ) || exit;

/**
 * Captures Elementor Pro form submissions.
 */
class Elementor extends Integration {

	/**
	 * {@inheritDoc}
	 */
	public static function is_available() {
		return defined( 'ELEMENTOR_PRO_VERSION' );
	}

	/**
	 * {@inheritDoc}
	 */
	public static function key() {
		return 'elementor';
	}

	/**
	 * {@inheritDoc}
	 */
	public static function label() {
		return 'Elementor Forms';
	}

	/**
	 * {@inheritDoc}
	 */
	public function register() {
		add_action( 'elementor_pro/forms/new_record', array( $this, 'capture' ), 10, 2 );
	}

	/**
	 * Stores the submission.
	 *
	 * @param \ElementorPro\Modules\Forms\Classes\Form_Record  $record  Record.
	 * @param \ElementorPro\Modules\Forms\Classes\Ajax_Handler $handler Handler.
	 */
	public function capture( $record, $handler ) {
		$fields = array();

		foreach ( (array) $record->get( 'fields' ) as $id => $field ) {
			$fields[] = array(
				'label' => $field['title'] ?? $id,
				'name'  => $field['id'] ?? $id,
				'type'  => $field['type'] ?? '',
				'value' => $field['raw_value'] ?? ( $field['value'] ?? '' ),
			);
		}

		$form_name = (string) $record->get_form_settings( 'form_name' );
		$form_id   = (string) $record->get_form_settings( 'id' );

		Capture::submission( self::key(), $form_id, $form_name, $fields );
	}
}
